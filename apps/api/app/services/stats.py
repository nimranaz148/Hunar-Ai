"""Track record and tier calculation service (v3 Phase 6 Tasks 100-102)."""

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.audit import record_audit_log
from app.models.booking import Booking
from app.models.business import Business
from app.models.content import ContentCalendar, ContentItem
from app.models.mentor import MentorProfile
from app.models.plan import LaunchPlan
from app.models.settings import Setting
from app.models.stats import FounderStats, MentorStats
from app.models.user import User
from app.schemas.stats import (
    MentorStatsResponse,
    TierOverrideRequest,
)
from app.services.notification import create_notification

DEFAULT_TIER_THRESHOLDS = {
    "rising": {
        "min_sessions": 3,
        "min_mentees": 2,
        "min_rating": 4.0,
    },
    "trusted": {
        "min_sessions": 10,
        "min_mentees": 6,
        "min_rating": 4.5,
        "max_no_show_rate": 0.05,
    },
    "top": {
        "min_sessions": 30,
        "min_mentees": 15,
        "min_rating": 4.7,
        "min_repeat_rate": 0.20,
    },
}


async def get_tier_thresholds(db: AsyncSession) -> dict[str, Any]:
    """Retrieve tier qualification thresholds from settings or use defaults (Task 101)."""
    query = select(Setting).where(Setting.key == "mentor_tier_thresholds")
    res = await db.execute(query)
    setting = res.scalar_one_or_none()

    if setting and isinstance(setting.value, dict):
        return setting.value
    return DEFAULT_TIER_THRESHOLDS


async def compute_mentor_stats(
    db: AsyncSession,
    *,
    mentor_id: uuid.UUID,
    thresholds: dict[str, Any] | None = None,
) -> MentorStats:
    """Compute Upwork-style track record and evaluate tier for a single mentor (Tasks 100, 101, 102)."""
    if thresholds is None:
        thresholds = await get_tier_thresholds(db)

    # 1. Fetch mentor profile
    prof_query = (
        select(MentorProfile)
        .options(selectinload(MentorProfile.user))
        .where(MentorProfile.id == mentor_id)
    )
    prof_res = await db.execute(prof_query)
    profile = prof_res.scalar_one_or_none()

    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Mentor profile not found",
        )

    mentor_user = profile.user
    mentor_email_domain = (
        mentor_user.email.split("@")[1].lower() if "@" in mentor_user.email else ""
    )

    # 2. Fetch all bookings for this mentor
    bookings_query = (
        select(Booking)
        .options(
            selectinload(Booking.entrepreneur),
            selectinload(Booking.presence_logs),
            selectinload(Booking.review),
        )
        .where(Booking.mentor_id == mentor_id)
    )
    bookings_res = await db.execute(bookings_query)
    all_bookings = bookings_res.scalars().all()

    total_bookings = len(all_bookings)
    accepted_bookings = [
        b for b in all_bookings if b.status in ("accepted", "scheduled", "completed", "reviewed")
    ]
    completed_bookings = [
        b for b in all_bookings if b.status in ("completed", "reviewed") and b.delivered
    ]

    sessions_completed = len(completed_bookings)
    total_verified_minutes = sum(b.verified_minutes for b in completed_bookings)

    # Unique mentees helped
    mentee_ids = [b.entrepreneur_id for b in completed_bookings]
    unique_mentees_set = set(mentee_ids)
    unique_mentees_count = len(unique_mentees_set)

    # Repeat mentee rate
    repeat_mentees = sum(1 for m_id in unique_mentees_set if mentee_ids.count(m_id) > 1)
    repeat_rate = (
        round(repeat_mentees / unique_mentees_count, 3) if unique_mentees_count > 0 else 0.0
    )

    # Reviews & ratings (only from delivered sessions)
    delivered_reviews = [b.review for b in completed_bookings if b.review is not None]
    review_count = len(delivered_reviews)
    rating = (
        round(sum(r.rating for r in delivered_reviews) / review_count, 2)
        if review_count > 0
        else 0.0
    )

    # On-time rate, no-show rate, cancel rate
    no_show_count = sum(1 for b in all_bookings if b.no_show)
    no_show_rate = round(no_show_count / len(accepted_bookings), 3) if accepted_bookings else 0.0

    cancelled_count = sum(1 for b in all_bookings if b.status in ("cancelled", "declined"))
    cancel_rate = round(cancelled_count / total_bookings, 3) if total_bookings else 0.0

    # On-time presence calculation
    on_time_count = 0
    for b in completed_bookings:
        mentor_presences = [p for p in b.presence_logs if p.user_id == mentor_user.id]
        if mentor_presences and b.scheduled_at:
            first_join = min(p.joined_at for p in mentor_presences)
            if first_join <= b.scheduled_at + timedelta(minutes=5):
                on_time_count += 1
        else:
            on_time_count += 1  # Default on-time if no presence log dispute
    on_time_rate = round(on_time_count / sessions_completed, 2) if sessions_completed > 0 else 1.0

    # Response time estimate (default 30 min)
    response_time_minutes = 30

    # 3. Anti-gaming suspicious patterns check (Task 102)
    suspicious_reasons: list[str] = []
    suspicious_flag = False

    # Check A: Same email domain between mentor and mentee
    common_domains = {"gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "hunar.pk"}
    for b in completed_bookings:
        if b.entrepreneur and "@" in b.entrepreneur.email:
            mentee_domain = b.entrepreneur.email.split("@")[1].lower()
            if mentee_domain == mentor_email_domain and mentee_domain not in common_domains:
                suspicious_reasons.append(
                    f"Matching private email domain with mentee: @{mentee_domain}"
                )
                suspicious_flag = True
                break

    # Check B: Burst of reviews (3+ reviews within 24 hours)
    if len(delivered_reviews) >= 3:
        sorted_reviews = sorted(delivered_reviews, key=lambda r: r.created_at)
        for i in range(len(sorted_reviews) - 2):
            if sorted_reviews[i + 2].created_at - sorted_reviews[i].created_at < timedelta(
                hours=24
            ):
                suspicious_reasons.append(
                    "Review burst detected: 3+ reviews received within 24 hours"
                )
                suspicious_flag = True
                break

    # 4. Evaluate Tier (Tasks 101, 102)
    # Demo mentors are excluded from earning tiers (Task 102)
    if profile.is_demo:
        computed_tier = "demo"
    else:
        top_req = thresholds.get("top", DEFAULT_TIER_THRESHOLDS["top"])
        trusted_req = thresholds.get("trusted", DEFAULT_TIER_THRESHOLDS["trusted"])
        rising_req = thresholds.get("rising", DEFAULT_TIER_THRESHOLDS["rising"])

        if (
            sessions_completed >= top_req.get("min_sessions", 30)
            and unique_mentees_count >= top_req.get("min_mentees", 15)
            and rating >= top_req.get("min_rating", 4.7)
            and repeat_rate >= top_req.get("min_repeat_rate", 0.20)
        ):
            computed_tier = "top"
        elif (
            sessions_completed >= trusted_req.get("min_sessions", 10)
            and unique_mentees_count >= trusted_req.get("min_mentees", 6)
            and rating >= trusted_req.get("min_rating", 4.5)
            and no_show_rate <= trusted_req.get("max_no_show_rate", 0.05)
        ):
            computed_tier = "trusted"
        elif (
            sessions_completed >= rising_req.get("min_sessions", 3)
            and unique_mentees_count >= rising_req.get("min_mentees", 2)
            and rating >= rising_req.get("min_rating", 4.0)
        ):
            computed_tier = "rising"
        else:
            computed_tier = "none"

    # 5. Fetch or create MentorStats record
    stats_query = select(MentorStats).where(MentorStats.mentor_id == mentor_id)
    stats_res = await db.execute(stats_query)
    stats_record = stats_res.scalar_one_or_none()

    old_tier = stats_record.tier if stats_record else "none"

    if not stats_record:
        stats_record = MentorStats(
            id=uuid.uuid4(),
            mentor_id=mentor_id,
            sessions_completed=sessions_completed,
            total_verified_minutes=total_verified_minutes,
            unique_mentees_helped=unique_mentees_count,
            repeat_mentee_rate=repeat_rate,
            rating=rating,
            review_count=review_count,
            response_time_minutes=response_time_minutes,
            on_time_rate=on_time_rate,
            no_show_rate=no_show_rate,
            cancel_rate=cancel_rate,
            tier=computed_tier,
            suspicious_flag=suspicious_flag,
            suspicious_reasons=suspicious_reasons,
            calculated_at=datetime.now(UTC),
        )
        db.add(stats_record)
    else:
        stats_record.sessions_completed = sessions_completed
        stats_record.total_verified_minutes = total_verified_minutes
        stats_record.unique_mentees_helped = unique_mentees_count
        stats_record.repeat_mentee_rate = repeat_rate
        stats_record.rating = rating
        stats_record.review_count = review_count
        stats_record.response_time_minutes = response_time_minutes
        stats_record.on_time_rate = on_time_rate
        stats_record.no_show_rate = no_show_rate
        stats_record.cancel_rate = cancel_rate
        stats_record.tier = computed_tier
        stats_record.suspicious_flag = suspicious_flag
        stats_record.suspicious_reasons = suspicious_reasons
        stats_record.calculated_at = datetime.now(UTC)

    # 6. Check for Tier Change (Task 101)
    if computed_tier != old_tier and computed_tier != "demo":
        await record_audit_log(
            db,
            actor_id=mentor_user.id,
            action="mentor.tier_changed",
            target_type="mentor_stats",
            target_id=str(mentor_id),
            after={
                "old_tier": old_tier,
                "new_tier": computed_tier,
                "sessions_completed": sessions_completed,
                "rating": rating,
            },
        )
        await create_notification(
            db,
            user_id=mentor_user.id,
            title=f"Congratulations! You've achieved {computed_tier.capitalize()} Mentor status",
            message=(
                f"Based on your verified track record ({sessions_completed} sessions, "
                f"{rating} rating), your profile has been awarded {computed_tier.capitalize()} status."
            ),
            notification_type="milestone",
        )

    await db.commit()
    await db.refresh(stats_record)
    return stats_record


async def compute_founder_stats(
    db: AsyncSession,
    *,
    entrepreneur_id: uuid.UUID,
) -> FounderStats:
    """Compute founder record for an entrepreneur (Task 100)."""
    # 1. Check business & launch plan
    biz_query = select(Business).where(Business.owner_id == entrepreneur_id)
    biz_res = await db.execute(biz_query)
    biz = biz_res.scalar_one_or_none()

    plan_approved = False
    posts_published = 0

    if biz:
        plan_query = select(LaunchPlan).where(
            LaunchPlan.business_id == biz.id, LaunchPlan.status == "approved"
        )
        plan_res = await db.execute(plan_query)
        plan = plan_res.scalar_one_or_none()
        plan_approved = plan is not None

        # Content posts published
        post_query = (
            select(func.count(ContentItem.id))
            .join(ContentCalendar, ContentItem.calendar_id == ContentCalendar.id)
            .where(
                ContentCalendar.business_id == biz.id,
                ContentItem.status == "published",
            )
        )
        post_res = await db.execute(post_query)
        posts_published = post_res.scalar() or 0

    # 2. Bookings / Sessions attended
    booking_query = select(Booking).where(
        Booking.entrepreneur_id == entrepreneur_id,
        Booking.status.in_(("completed", "reviewed")),
        Booking.delivered.is_(True),
    )
    booking_res = await db.execute(booking_query)
    attended_bookings = booking_res.scalars().all()

    sessions_attended = len(attended_bookings)
    verified_minutes = sum(b.verified_minutes for b in attended_bookings)

    # 3. Active day streak (defaults to 1 or calculated from activity)
    active_day_streak = max(1, min(posts_published + sessions_attended, 30))

    # 4. Fetch or create FounderStats
    f_query = select(FounderStats).where(FounderStats.entrepreneur_id == entrepreneur_id)
    f_res = await db.execute(f_query)
    f_record = f_res.scalar_one_or_none()

    if not f_record:
        f_record = FounderStats(
            id=uuid.uuid4(),
            entrepreneur_id=entrepreneur_id,
            plan_approved=plan_approved,
            posts_published=posts_published,
            active_day_streak=active_day_streak,
            sessions_attended=sessions_attended,
            verified_session_minutes=verified_minutes,
            confirmed_orders_count=0,
            share_with_mentor=True,
            calculated_at=datetime.now(UTC),
        )
        db.add(f_record)
    else:
        f_record.plan_approved = plan_approved
        f_record.posts_published = posts_published
        f_record.active_day_streak = active_day_streak
        f_record.sessions_attended = sessions_attended
        f_record.verified_session_minutes = verified_minutes
        f_record.calculated_at = datetime.now(UTC)

    await db.commit()
    await db.refresh(f_record)
    return f_record


async def recompute_all_stats(db: AsyncSession) -> tuple[int, int, int]:
    """Nightly batch job recalculating all mentor and founder track records (Tasks 100, 101)."""
    thresholds = await get_tier_thresholds(db)

    # Recompute mentors
    mentors_query = select(MentorProfile)
    mentors_res = await db.execute(mentors_query)
    mentors = mentors_res.scalars().all()

    tier_changes = 0
    mentors_computed = 0
    for m in mentors:
        # Check old tier
        stats_query = select(MentorStats.tier).where(MentorStats.mentor_id == m.id)
        old_res = await db.execute(stats_query)
        old_tier = old_res.scalar() or "none"

        updated = await compute_mentor_stats(db, mentor_id=m.id, thresholds=thresholds)
        if updated.tier != old_tier:
            tier_changes += 1
        mentors_computed += 1

    # Recompute founders
    users_query = select(User).where(User.role == "entrepreneur")
    users_res = await db.execute(users_query)
    founders = users_res.scalars().all()

    founders_computed = 0
    for u in founders:
        await compute_founder_stats(db, entrepreneur_id=u.id)
        founders_computed += 1

    return mentors_computed, founders_computed, tier_changes


async def override_mentor_tier(
    db: AsyncSession,
    *,
    current_admin: User,
    mentor_id: uuid.UUID,
    data: TierOverrideRequest,
) -> MentorStatsResponse:
    """Super Admin manual tier override with audit logging (Task 101)."""
    stats_query = select(MentorStats).where(MentorStats.mentor_id == mentor_id)
    stats_res = await db.execute(stats_query)
    stats = stats_res.scalar_one_or_none()

    if not stats:
        stats = await compute_mentor_stats(db, mentor_id=mentor_id)

    old_override = stats.tier_override
    stats.tier_override = data.tier
    stats.tier_override_reason = data.reason
    stats.calculated_at = datetime.now(UTC)

    # Fetch mentor profile user for notification
    prof_query = select(MentorProfile).where(MentorProfile.id == mentor_id)
    prof_res = await db.execute(prof_query)
    prof = prof_res.scalar_one_or_none()

    await record_audit_log(
        db,
        actor_id=current_admin.id,
        action="admin.mentor_tier_override",
        target_type="mentor_stats",
        target_id=str(mentor_id),
        after={
            "old_override": old_override,
            "new_override": data.tier,
            "reason": data.reason,
            "admin_name": current_admin.name,
        },
    )

    if prof:
        await create_notification(
            db,
            user_id=prof.user_id,
            title=f"Tier Status Updated to {data.tier.capitalize()}",
            message=f"Your mentor tier was updated by Hunar Administration: {data.reason}",
            notification_type="admin",
        )

    await db.commit()
    await db.refresh(stats)

    return to_mentor_stats_response(stats)


def to_mentor_stats_response(stats: MentorStats) -> MentorStatsResponse:
    """Map SQLAlchemy MentorStats to Pydantic response."""
    effective_tier = stats.tier_override if stats.tier_override else stats.tier
    return MentorStatsResponse(
        mentor_id=stats.mentor_id,
        sessions_completed=stats.sessions_completed or 0,
        total_verified_minutes=stats.total_verified_minutes or 0,
        unique_mentees_helped=stats.unique_mentees_helped or 0,
        repeat_mentee_rate=stats.repeat_mentee_rate
        if stats.repeat_mentee_rate is not None
        else 0.0,
        rating=stats.rating if stats.rating is not None else 0.0,
        review_count=stats.review_count or 0,
        response_time_minutes=stats.response_time_minutes or 0,
        on_time_rate=stats.on_time_rate if stats.on_time_rate is not None else 1.0,
        no_show_rate=stats.no_show_rate if stats.no_show_rate is not None else 0.0,
        cancel_rate=stats.cancel_rate if stats.cancel_rate is not None else 0.0,
        tier=stats.tier or "none",
        tier_override=stats.tier_override,
        tier_override_reason=stats.tier_override_reason,
        effective_tier=effective_tier or "none",
        suspicious_flag=bool(stats.suspicious_flag),
        suspicious_reasons=stats.suspicious_reasons or [],
        calculated_at=stats.calculated_at or datetime.now(UTC),
    )
