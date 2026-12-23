"""Mentorship service layer: relationships, health tracking, automated nudges, and RelationshipCoach brief (v3 Phase 9 Task 116)."""

import uuid
from datetime import UTC, datetime

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.agents.mentor_brief import run_relationship_coach_agent
from app.core.audit import record_audit_log
from app.models.booking import Booking
from app.models.business import Business
from app.models.content import ContentCalendar, ContentItem
from app.models.mentor import MentorProfile
from app.models.mentorship import Mentorship
from app.models.metrics import MetricsSnapshot
from app.models.plan import LaunchPlan, PlanTask
from app.models.user import User
from app.schemas.mentorship import MentorshipBriefResponse, MentorshipResponse
from app.services.notification import notify


def calculate_health_signal(
    days_since_contact: int,
    missed_sessions_count: int,
    action_items_completed: int = 0,
) -> str:
    """Calculate mentorship health signal (v3 Phase 9 Task 116).

    Signals:
    - 'at_risk': >14 days since last contact OR >= 2 missed sessions.
    - 'needs_attention': 8-14 days since last contact OR 1 missed session.
    - 'healthy': <= 7 days since last contact AND 0 missed sessions.
    """
    if days_since_contact > 14 or missed_sessions_count >= 2:
        return "at_risk"
    if days_since_contact > 7 or missed_sessions_count >= 1:
        return "needs_attention"
    return "healthy"


async def ensure_mentorship_on_session_completed(
    db: AsyncSession,
    mentor_id: uuid.UUID,
    mentee_id: uuid.UUID,
    goal: str | None = None,
) -> Mentorship:
    """Create or update mentorship relationship on first/ongoing completed session (v3 P9.C)."""
    stmt = select(Mentorship).where(
        Mentorship.mentor_id == mentor_id,
        Mentorship.mentee_id == mentee_id,
    )
    res = await db.execute(stmt)
    mentorship = res.scalar_one_or_none()

    now = datetime.now(UTC)
    if mentorship is None:
        mentorship = Mentorship(
            id=uuid.uuid4(),
            mentor_id=mentor_id,
            mentee_id=mentee_id,
            goal=goal or "Grow sustainable home enterprise with personalized mentor guidance.",
            status="active",
            health_signal="healthy",
            days_since_contact=0,
            missed_sessions_count=0,
            action_items_completed_count=0,
            started_at=now,
            last_contact_at=now,
        )
        db.add(mentorship)
        await db.flush()
        await record_audit_log(
            db=db,
            action="mentorship.created",
            actor_id=mentee_id,
            actor_role="entrepreneur",
            target_type="mentorship",
            target_id=str(mentorship.id),
            after={"mentor_id": str(mentor_id), "mentee_id": str(mentee_id)},
        )
    else:
        mentorship.last_contact_at = now
        mentorship.days_since_contact = 0
        mentorship.health_signal = "healthy"
        await db.flush()

    return mentorship


async def list_mentorships(
    db: AsyncSession,
    current_user: User,
) -> list[MentorshipResponse]:
    """List mentorships accessible to the current user (scoped to role)."""
    stmt = (
        select(Mentorship)
        .options(
            selectinload(Mentorship.mentor).selectinload(MentorProfile.user),
            selectinload(Mentorship.mentee),
        )
        .order_by(Mentorship.started_at.desc())
    )

    if current_user.role == "mentor":
        mentor_subquery = select(MentorProfile.id).where(MentorProfile.user_id == current_user.id)
        stmt = stmt.where(Mentorship.mentor_id.in_(mentor_subquery))
    elif current_user.role == "entrepreneur":
        stmt = stmt.where(Mentorship.mentee_id == current_user.id)
    # super_admin sees all

    res = await db.execute(stmt)
    rows = res.scalars().all()

    now = datetime.now(UTC)
    output: list[MentorshipResponse] = []
    for m in rows:
        # refresh dynamic days_since_contact
        if m.last_contact_at:
            m.days_since_contact = max(0, (now - m.last_contact_at).days)
        m.health_signal = calculate_health_signal(
            m.days_since_contact, m.missed_sessions_count, m.action_items_completed_count
        )

        mentor_name = m.mentor.user.name if (m.mentor and m.mentor.user) else "Hunar Mentor"
        mentee_name = m.mentee.name if m.mentee else "Entrepreneur"

        output.append(
            MentorshipResponse(
                id=m.id,
                mentor_id=m.mentor_id,
                mentor_name=mentor_name,
                mentee_id=m.mentee_id,
                mentee_name=mentee_name,
                goal=m.goal,
                status=m.status,
                health_signal=m.health_signal,
                days_since_contact=m.days_since_contact,
                missed_sessions_count=m.missed_sessions_count,
                action_items_completed_count=m.action_items_completed_count,
                started_at=m.started_at,
                last_contact_at=m.last_contact_at,
            )
        )
    return output


async def get_mentorship(
    db: AsyncSession,
    mentorship_id: uuid.UUID,
    current_user: User,
) -> MentorshipResponse:
    """Retrieve a single mentorship relationship with ownership check."""
    stmt = (
        select(Mentorship)
        .options(
            selectinload(Mentorship.mentor).selectinload(MentorProfile.user),
            selectinload(Mentorship.mentee),
        )
        .where(Mentorship.id == mentorship_id)
    )
    res = await db.execute(stmt)
    m = res.scalar_one_or_none()
    if not m:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Mentorship not found")

    is_owner = (
        current_user.role == "super_admin"
        or (current_user.role == "entrepreneur" and m.mentee_id == current_user.id)
        or (current_user.role == "mentor" and m.mentor and m.mentor.user_id == current_user.id)
    )
    if not is_owner:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied to this mentorship record",
        )

    now = datetime.now(UTC)
    if m.last_contact_at:
        m.days_since_contact = max(0, (now - m.last_contact_at).days)
    m.health_signal = calculate_health_signal(
        m.days_since_contact, m.missed_sessions_count, m.action_items_completed_count
    )

    mentor_name = m.mentor.user.name if (m.mentor and m.mentor.user) else "Hunar Mentor"
    mentee_name = m.mentee.name if m.mentee else "Entrepreneur"

    return MentorshipResponse(
        id=m.id,
        mentor_id=m.mentor_id,
        mentor_name=mentor_name,
        mentee_id=m.mentee_id,
        mentee_name=mentee_name,
        goal=m.goal,
        status=m.status,
        health_signal=m.health_signal,
        days_since_contact=m.days_since_contact,
        missed_sessions_count=m.missed_sessions_count,
        action_items_completed_count=m.action_items_completed_count,
        started_at=m.started_at,
        last_contact_at=m.last_contact_at,
    )


async def generate_relationship_coach_brief(
    db: AsyncSession,
    mentorship_id: uuid.UUID,
    current_user: User,
) -> MentorshipBriefResponse:
    """Generate synthesized next-session brief using RelationshipCoach agent (v3 Phase 9 Task 116)."""
    stmt = (
        select(Mentorship)
        .options(
            selectinload(Mentorship.mentor).selectinload(MentorProfile.user),
            selectinload(Mentorship.mentee),
        )
        .where(Mentorship.id == mentorship_id)
    )
    res = await db.execute(stmt)
    m = res.scalar_one_or_none()
    if not m:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Mentorship not found")

    is_authorized = current_user.role in ("mentor", "super_admin") and (
        current_user.role == "super_admin" or (m.mentor and m.mentor.user_id == current_user.id)
    )
    if not is_authorized:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the assigned mentor or super admin can generate a relationship brief",
        )

    # Fetch mentee business
    biz_stmt = select(Business).where(Business.owner_id == m.mentee_id)
    biz = (await db.execute(biz_stmt)).scalar_one_or_none()
    biz_name = biz.name if biz else "Home Venture"
    biz_niche = biz.niche if biz else "Micro-business"
    biz_city = biz.city if biz else "Pakistan"
    biz_budget = biz.budget_pkr if biz else 20000

    # Fetch latest completed booking session notes
    last_booking_stmt = (
        select(Booking)
        .where(
            Booking.mentor_id == m.mentor_id,
            Booking.entrepreneur_id == m.mentee_id,
            Booking.status == "completed",
        )
        .order_by(Booking.created_at.desc())
        .limit(1)
    )
    last_booking = (await db.execute(last_booking_stmt)).scalar_one_or_none()
    session_notes = last_booking.session_notes if last_booking else None

    # Fetch latest metrics snapshot
    metrics_stmt = (
        (
            select(MetricsSnapshot)
            .where(MetricsSnapshot.business_id == biz.id)
            .order_by(MetricsSnapshot.period_end.desc(), MetricsSnapshot.created_at.desc())
            .limit(1)
        )
        if biz
        else None
    )
    latest_metrics = (
        (await db.execute(metrics_stmt)).scalar_one_or_none() if metrics_stmt is not None else None
    )
    metrics_summary = None
    if latest_metrics:
        metrics_summary = (
            f"Latest metrics ({latest_metrics.period_end}): "
            f"Views: {latest_metrics.views}, Reach: {latest_metrics.reach}, "
            f"Orders: {latest_metrics.orders}, Revenue: PKR {latest_metrics.revenue_pkr:,}."
        )

    # Real progress numbers for the brief: launch-plan tasks and posted content.
    tasks_total = 0
    tasks_completed = 0
    content_posted = 0
    if biz:
        task_rows = (
            await db.execute(
                select(PlanTask.status, func.count())
                .join(LaunchPlan, PlanTask.plan_id == LaunchPlan.id)
                .where(LaunchPlan.business_id == biz.id)
                .group_by(PlanTask.status)
            )
        ).all()
        tasks_total = sum(count for _, count in task_rows)
        tasks_completed = sum(
            count for task_status, count in task_rows if task_status == "completed"
        )
        content_posted = (
            await db.execute(
                select(func.count())
                .select_from(ContentItem)
                .join(ContentCalendar, ContentItem.calendar_id == ContentCalendar.id)
                .where(ContentCalendar.business_id == biz.id, ContentItem.status == "posted")
            )
        ).scalar() or 0

    # Action items come from the last session's summary, never invented.
    action_items = [
        str(item.get("title", "")).strip()
        for item in (last_booking.action_items or [] if last_booking else [])
        if isinstance(item, dict) and str(item.get("title", "")).strip()
    ]

    # Run RelationshipCoach agent
    brief_output = await run_relationship_coach_agent(
        entrepreneur_name=m.mentee.name if m.mentee else "Mentee",
        business_name=biz_name,
        niche=biz_niche,
        city=biz_city,
        budget_pkr=biz_budget,
        tasks_total=tasks_total,
        tasks_completed=tasks_completed,
        content_posted=content_posted,
        session_notes=session_notes,
        action_items=action_items or None,
        metrics_summary=metrics_summary,
        days_since_contact=m.days_since_contact,
        missed_sessions_count=m.missed_sessions_count,
    )

    await record_audit_log(
        db=db,
        action="mentorship.brief_generated",
        actor_id=current_user.id,
        actor_role=current_user.role,
        target_type="mentorship",
        target_id=str(m.id),
        after={"mentorship_id": str(m.id), "health": m.health_signal},
    )

    return MentorshipBriefResponse(mentorship_id=m.id, brief=brief_output)


async def trigger_mentorship_health_check(db: AsyncSession, mentorship_id: uuid.UUID) -> str:
    """Evaluate health and dispatch nudges if health drops (v3 Phase 9 Task 116)."""
    stmt = (
        select(Mentorship)
        .options(
            selectinload(Mentorship.mentor).selectinload(MentorProfile.user),
            selectinload(Mentorship.mentee),
        )
        .where(Mentorship.id == mentorship_id)
    )
    m = (await db.execute(stmt)).scalar_one_or_none()
    if not m:
        return "not_found"

    now = datetime.now(UTC)
    if m.last_contact_at:
        m.days_since_contact = max(0, (now - m.last_contact_at).days)
    new_health = calculate_health_signal(
        m.days_since_contact, m.missed_sessions_count, m.action_items_completed_count
    )

    old_health = m.health_signal
    m.health_signal = new_health
    await db.flush()

    # If dropped to needs_attention or at_risk, dispatch nudges
    if new_health in ("needs_attention", "at_risk") and old_health != new_health:
        mentor_user_id = m.mentor.user_id if m.mentor else None
        mentee_user_id = m.mentee_id

        if mentee_user_id:
            await notify(
                db=db,
                user_id=mentee_user_id,
                kind="mentorship_nudge",
                title="Mentorship Check-in",
                body=f"It has been {m.days_since_contact} days since your last mentor session. Keep your momentum going and book your next check-in!",
                link="/mentor/browse",
            )
        if mentor_user_id:
            await notify(
                db=db,
                user_id=mentor_user_id,
                kind="mentorship_nudge",
                title="Mentee Momentum Alert",
                body=f"Your mentee hasn't had a session in {m.days_since_contact} days. Check their progress and send an encouraging note.",
                link="/mentor/mentees",
            )

    return new_health
