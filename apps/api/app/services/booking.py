"""Service layer for Booking operations and simulated payments (PRD §5 F-019, §10 W-005, §13.2)."""

import logging
import uuid
from datetime import UTC, datetime, timedelta

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.agents.budget import PAKISTAN
from app.core.audit import record_audit_log
from app.models.booking import Booking, PaymentSim, Review, SessionPresence
from app.models.business import Business
from app.models.mentor import MentorProfile, MentorService
from app.models.plan import LaunchPlan, PlanTask
from app.models.user import User
from app.schemas.booking import (
    ActionItemItem,
    AddToPlanResponse,
    AgoraUsageResponse,
    BookingCreateRequest,
    BookingDetailResponse,
    BookingItemResponse,
    BookingReviewRequest,
    BookingReviewResponse,
    BookingUpdateRequest,
    MeetingLinkUpdateRequest,
    PaymentAccountsResponse,
    PresenceActionRequest,
    ReceiptUploadRequest,
    RoomTokenResponse,
    SessionNotesCreateRequest,
    SessionPresenceResponse,
    SessionSummaryResponse,
)
from app.services.agora import generate_rtc_token, generate_rtc_uid
from app.services.chat import ensure_booking_conversation
from app.services.notification import notify
from app.services.session_summary import run_session_summary_agent

logger = logging.getLogger(__name__)


async def get_payment_accounts(db: AsyncSession) -> PaymentAccountsResponse:
    """Manual payment accounts set by the Super Admin in System Settings.

    Configured only with an account title and at least one wallet number or a full bank
    account, so the page never shows half an account or placeholder numbers.
    """
    from app.services.admin import get_settings

    cfg = await get_settings(db)
    has_wallet = bool(cfg.payment_jazzcash_number or cfg.payment_easypaisa_number)
    has_bank = bool(cfg.payment_bank_name and cfg.payment_bank_iban)
    return PaymentAccountsResponse(
        configured=bool(cfg.payment_account_title) and (has_wallet or has_bank),
        account_title=cfg.payment_account_title,
        jazzcash_number=cfg.payment_jazzcash_number,
        easypaisa_number=cfg.payment_easypaisa_number,
        bank_name=cfg.payment_bank_name,
        bank_iban=cfg.payment_bank_iban,
    )


def _build_booking_detail_response(
    booking: Booking,
    *,
    current_user: User | None = None,
) -> BookingDetailResponse:
    review_resp = None
    review_obj = getattr(booking, "review", None)
    if review_obj is not None:
        review_resp = BookingReviewResponse(
            id=review_obj.id,
            booking_id=review_obj.booking_id,
            mentor_id=review_obj.mentor_id,
            entrepreneur_id=review_obj.entrepreneur_id,
            rating=review_obj.rating,
            comment=review_obj.comment,
            created_at=review_obj.created_at,
        )

    receipt_url = None
    if current_user and (
        current_user.id == booking.entrepreneur_id or current_user.role == "super_admin"
    ):
        receipt_url = booking.receipt_url
    elif not current_user:
        receipt_url = booking.receipt_url

    return BookingDetailResponse(
        id=booking.id,
        service_id=booking.service_id,
        service_title=booking.service.title,
        service_type=booking.service.type,
        mentor_id=booking.mentor_id,
        mentor_name=booking.mentor.user.name,
        mentor_avatar_url=booking.mentor.avatar_url,
        entrepreneur_id=booking.entrepreneur_id,
        entrepreneur_name=booking.entrepreneur.name,
        status=booking.status,
        amount_pkr=booking.payment.amount_pkr if booking.payment else booking.service.price_pkr,
        duration_min=booking.service.duration_min,
        scheduled_at=booking.scheduled_at,
        created_at=booking.created_at,
        notes=booking.notes,
        session_notes=booking.session_notes,
        service_description=booking.service.description,
        payment_status=booking.payment.status if booking.payment else "held",
        payment_mode=booking.payment_mode or "demo",
        meeting_url=booking.meeting_url,
        phone_contact=booking.phone_contact,
        receipt_url=receipt_url,
        receipt_uploaded_at=booking.receipt_uploaded_at,
        receipt_status=booking.receipt_status or "none",
        receipt_note=booking.receipt_note,
        verified_minutes=getattr(booking, "verified_minutes", 0) or 0,
        delivered=bool(getattr(booking, "delivered", False)),
        no_show=bool(getattr(booking, "no_show", False)),
        action_items=getattr(booking, "action_items", None),
        reminder_24h_sent=bool(getattr(booking, "reminder_24h_sent", False)),
        reminder_15m_sent=bool(getattr(booking, "reminder_15m_sent", False)),
        review=review_resp,
        updated_at=booking.updated_at,
    )


async def create_booking(
    db: AsyncSession,
    *,
    current_user: User,
    data: BookingCreateRequest,
    ip: str | None = None,
    user_agent: str | None = None,
) -> BookingDetailResponse:
    """Create a new service booking request and hold payment in simulated escrow (PRD §5 F-019, W-005)."""
    service_query = (
        select(MentorService)
        .options(
            selectinload(MentorService.mentor).selectinload(MentorProfile.user),
        )
        .where(MentorService.id == data.service_id)
    )
    result = await db.execute(service_query)
    service = result.scalar_one_or_none()

    if not service:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Mentor service not found",
        )

    if not service.active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Service is not active and cannot be booked",
        )

    if service.mentor.status != "active":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mentor is not currently active",
        )

    if service.mentor.user_id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mentors cannot book their own services",
        )

    from datetime import UTC, datetime

    now = datetime.now(UTC)
    booking_id = uuid.uuid4()

    payment_mode = (data.payment_mode or "demo").lower()
    if payment_mode == "manual" and not (await get_payment_accounts(db)).configured:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Manual payments are not set up yet. Please choose another payment option.",
        )
    initial_payment_status = "held" if payment_mode == "demo" else "pending"

    # 1. Create booking row
    booking = Booking(
        id=booking_id,
        service_id=service.id,
        mentor_id=service.mentor_id,
        entrepreneur_id=current_user.id,
        status="requested",
        scheduled_at=data.scheduled_at,
        notes=data.notes,
        payment_mode=payment_mode,
        receipt_status="none",
        created_at=now,
    )
    db.add(booking)
    await db.flush()

    # 2. Create simulated escrow payment
    payment = PaymentSim(
        id=uuid.uuid4(),
        booking_id=booking_id,
        amount_pkr=service.price_pkr,
        status=initial_payment_status,
        created_at=now,
    )
    db.add(payment)
    await db.flush()

    # 3. Record immutable audit event
    await record_audit_log(
        db=db,
        action="booking.created",
        actor_id=current_user.id,
        actor_role=current_user.role,
        target_type="booking",
        target_id=str(booking.id),
        ip=ip,
        user_agent=user_agent,
        after={
            "booking_id": str(booking.id),
            "service_id": str(service.id),
            "amount_pkr": service.price_pkr,
            "status": "requested",
        },
    )
    await notify(
        db,
        service.mentor.user_id,
        "booking",
        "New session request",
        f'{current_user.name} requested "{service.title}". Accept or decline it from your dashboard.',
        link="/mentor",
    )

    await db.commit()

    return BookingDetailResponse(
        id=booking.id,
        service_id=service.id,
        service_title=service.title,
        service_type=service.type,
        mentor_id=service.mentor_id,
        mentor_name=service.mentor.user.name,
        mentor_avatar_url=service.mentor.avatar_url,
        entrepreneur_id=current_user.id,
        entrepreneur_name=current_user.name,
        status=booking.status,
        amount_pkr=payment.amount_pkr,
        duration_min=service.duration_min,
        scheduled_at=booking.scheduled_at,
        created_at=booking.created_at,
        notes=booking.notes,
        session_notes=booking.session_notes,
        service_description=service.description,
        payment_status=payment.status,
        updated_at=booking.updated_at,
    )


async def list_bookings(
    db: AsyncSession,
    *,
    current_user: User,
    page: int = 1,
    page_size: int = 20,
    status_filter: str | None = None,
) -> tuple[list[BookingItemResponse], int]:
    """List bookings scoped strictly by role (PRD §5 F-019, F-020, §12.3)."""
    query = select(Booking).options(
        selectinload(Booking.service),
        selectinload(Booking.mentor).selectinload(MentorProfile.user),
        selectinload(Booking.entrepreneur),
        selectinload(Booking.payment),
    )

    if current_user.role == "entrepreneur":
        query = query.where(Booking.entrepreneur_id == current_user.id)
    elif current_user.role == "mentor":
        mentor_prof_res = await db.execute(
            select(MentorProfile).where(MentorProfile.user_id == current_user.id)
        )
        mentor_prof = mentor_prof_res.scalar_one_or_none()
        if not mentor_prof:
            return [], 0
        query = query.where(Booking.mentor_id == mentor_prof.id)
    # super_admin sees all

    if status_filter:
        if status_filter == "completed":
            query = query.where(Booking.status.in_(["completed", "reviewed"]))
        else:
            query = query.where(Booking.status == status_filter)

    count_query = select(func.count()).select_from(query.subquery())
    count_res = await db.execute(count_query)
    total = count_res.scalar() or 0

    items_res = await db.execute(
        query.order_by(Booking.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    )
    bookings = items_res.scalars().all()

    items = [
        BookingItemResponse(
            id=b.id,
            service_id=b.service_id,
            service_title=b.service.title,
            service_type=b.service.type,
            mentor_id=b.mentor_id,
            mentor_name=b.mentor.user.name,
            mentor_avatar_url=b.mentor.avatar_url,
            entrepreneur_id=b.entrepreneur_id,
            entrepreneur_name=b.entrepreneur.name,
            status=b.status,
            amount_pkr=b.payment.amount_pkr if b.payment else b.service.price_pkr,
            duration_min=b.service.duration_min,
            scheduled_at=b.scheduled_at,
            created_at=b.created_at,
            payment_status=b.payment.status if b.payment else "held",
            payment_mode=b.payment_mode or "demo",
            receipt_status=b.receipt_status or "none",
            verified_minutes=getattr(b, "verified_minutes", 0) or 0,
            delivered=bool(getattr(b, "delivered", False)),
            no_show=bool(getattr(b, "no_show", False)),
            action_items=getattr(b, "action_items", None),
            reminder_24h_sent=bool(getattr(b, "reminder_24h_sent", False)),
            reminder_15m_sent=bool(getattr(b, "reminder_15m_sent", False)),
        )
        for b in bookings
    ]

    return items, total


async def get_booking_by_id(
    db: AsyncSession,
    *,
    current_user: User,
    booking_id: uuid.UUID,
) -> BookingDetailResponse:
    """Retrieve full details of a booking with participant authorization check (PRD §5 F-019, §13.2)."""
    booking_query = (
        select(Booking)
        .options(
            selectinload(Booking.service),
            selectinload(Booking.mentor).selectinload(MentorProfile.user),
            selectinload(Booking.entrepreneur),
            selectinload(Booking.payment),
            selectinload(Booking.review),
        )
        .where(Booking.id == booking_id)
    )
    result = await db.execute(booking_query)
    booking = result.scalar_one_or_none()

    if not booking:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Booking not found",
        )

    is_entrepreneur = booking.entrepreneur_id == current_user.id
    is_mentor = booking.mentor.user_id == current_user.id
    is_admin = current_user.role == "super_admin"

    if not (is_entrepreneur or is_mentor or is_admin):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: you are not a participant in this booking",
        )

    return _build_booking_detail_response(booking, current_user=current_user)


async def update_booking(
    db: AsyncSession,
    *,
    current_user: User,
    booking_id: uuid.UUID,
    data: BookingUpdateRequest,
    ip: str | None = None,
    user_agent: str | None = None,
) -> BookingDetailResponse:
    """Update booking status or notes with participant authorization checks (PRD §5 F-019, F-020, §10 W-005, §13.2)."""
    from datetime import UTC, datetime

    booking_query = (
        select(Booking)
        .options(
            selectinload(Booking.service),
            selectinload(Booking.mentor).selectinload(MentorProfile.user),
            selectinload(Booking.entrepreneur),
            selectinload(Booking.payment),
            selectinload(Booking.review),
        )
        .where(Booking.id == booking_id)
    )
    result = await db.execute(booking_query)
    booking = result.scalar_one_or_none()

    if not booking:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Booking not found",
        )

    is_entrepreneur = booking.entrepreneur_id == current_user.id
    is_mentor = booking.mentor.user_id == current_user.id
    is_admin = current_user.role == "super_admin"

    if not (is_entrepreneur or is_mentor or is_admin):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: you are not a participant in this booking",
        )

    old_status = booking.status

    if data.status and data.status != old_status:
        # Validate allowed transitions
        if data.status == "cancelled":
            # Per PRD W-005: Booking cancelled before session -> payment refunded
            if old_status in ["completed", "reviewed", "cancelled", "declined"]:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Cannot cancel a booking that is already {old_status}",
                )
            booking.status = "cancelled"
            if booking.payment:
                booking.payment.status = "refunded"
            action_name = "booking.cancelled"

        elif data.status == "accepted":
            if not (is_mentor or is_admin):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Only the mentor can accept a booking request",
                )
            if old_status != "requested":
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Cannot accept booking in {old_status} status",
                )
            booking.status = "accepted"
            action_name = "booking.accepted"
            # The booking chat opens when the mentor accepts (v3 P2).
            await ensure_booking_conversation(db, booking)

        elif data.status == "declined":
            if not (is_mentor or is_admin):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Only the mentor can decline a booking request",
                )
            if old_status != "requested":
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Cannot decline booking in {old_status} status",
                )
            booking.status = "declined"
            if booking.payment:
                booking.payment.status = "refunded"
            action_name = "booking.declined"

        elif data.status == "completed":
            if not (is_mentor or is_admin):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Only the mentor or admin can mark a booking as completed",
                )
            if old_status not in ["accepted", "scheduled"]:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Cannot complete booking in {old_status} status",
                )
            booking.status = "completed"
            if booking.payment:
                booking.payment.status = "released"
            action_name = "booking.completed"

        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid booking status transition: {data.status}",
            )

        await record_audit_log(
            db=db,
            action=action_name,
            actor_id=current_user.id,
            actor_role=current_user.role,
            target_type="booking",
            target_id=str(booking.id),
            ip=ip,
            user_agent=user_agent,
            before={"status": old_status},
            after={"status": booking.status},
        )
        await _notify_status_change(db, booking, actor_id=current_user.id)

    if data.notes is not None:
        booking.notes = data.notes

    if data.session_notes is not None:
        if not (is_mentor or is_admin):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only the mentor can add session notes",
            )
        booking.session_notes = data.session_notes

    if data.scheduled_at is not None:
        booking.scheduled_at = data.scheduled_at

    booking.updated_at = datetime.now(UTC)

    await db.commit()

    return _build_booking_detail_response(booking, current_user=current_user)


async def add_session_notes(
    db: AsyncSession,
    *,
    current_user: User,
    booking_id: uuid.UUID,
    data: SessionNotesCreateRequest,
    ip: str | None = None,
    user_agent: str | None = None,
) -> BookingDetailResponse:
    """Submit post-session advisory notes. Automatically marks booking as completed and releases escrow payment (F-027 / PRD §10 W-005)."""
    from datetime import UTC, datetime

    booking_query = (
        select(Booking)
        .options(
            selectinload(Booking.service),
            selectinload(Booking.mentor).selectinload(MentorProfile.user),
            selectinload(Booking.entrepreneur),
            selectinload(Booking.payment),
            selectinload(Booking.review),
        )
        .where(Booking.id == booking_id)
    )
    result = await db.execute(booking_query)
    booking = result.scalar_one_or_none()

    if not booking:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Booking not found",
        )

    is_mentor = booking.mentor.user_id == current_user.id
    is_admin = current_user.role == "super_admin"

    if not (is_mentor or is_admin):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: only the assigned mentor or super admin can submit session notes",
        )

    if booking.status in ["cancelled", "declined"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot add session notes to a {booking.status} booking",
        )

    if booking.status == "requested":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot add session notes to a pending booking request; please accept the booking first",
        )

    old_status = booking.status
    old_notes = booking.session_notes

    # Set session notes
    booking.session_notes = data.session_notes
    booking.updated_at = datetime.now(UTC)

    # Hunar v3 Phase 4: Run SessionSummaryAgent to extract 3-5 action items for entrepreneur
    try:
        action_items, _ = await run_session_summary_agent(
            db,
            booking_id=booking.id,
            session_notes=data.session_notes,
            user_id=current_user.id,
        )
        booking.action_items = action_items
    except Exception:
        # Notes still save if the summary agent fails; the mentor can re-run it later.
        logger.exception("Session summary failed for booking %s", booking.id)

    # Per PRD §10 W-005 step 7-8: Mentor adds session notes -> status=completed -> payment released
    if booking.status != "completed":
        booking.status = "completed"
        if booking.payment:
            booking.payment.status = "released"
        # Hunar v3 Phase 9 Task 116: Ensure mentorship relationship record on completed session
        try:
            from app.services.mentorship import ensure_mentorship_on_session_completed

            await ensure_mentorship_on_session_completed(
                db=db,
                mentor_id=booking.mentor_id,
                mentee_id=booking.entrepreneur_id,
                goal=booking.service.title if booking.service else None,
            )
        except Exception:
            logger.exception("Could not record mentorship for booking %s", booking.id)

    await record_audit_log(
        db=db,
        action="booking.session_notes_added",
        actor_id=current_user.id,
        actor_role=current_user.role,
        target_type="booking",
        target_id=str(booking.id),
        ip=ip,
        user_agent=user_agent,
        before={"status": old_status, "has_session_notes": bool(old_notes)},
        after={"status": booking.status, "has_session_notes": True},
    )
    await _notify_status_change(db, booking, actor_id=current_user.id)

    await db.commit()

    return _build_booking_detail_response(booking, current_user=current_user)


_STATUS_MESSAGES: dict[str, tuple[str, str]] = {
    "accepted": ("Session accepted", 'Your mentor accepted "{title}".'),
    "declined": (
        "Session declined",
        'Your mentor declined "{title}". Your demo payment hold was refunded.',
    ),
    "cancelled": ("Session cancelled", '"{title}" was cancelled.'),
    "completed": (
        "Session completed",
        '"{title}" is complete. Your mentor\'s notes are ready, and you can leave a review.',
    ),
}


async def _notify_status_change(db: AsyncSession, booking: Booking, actor_id: uuid.UUID) -> None:
    """Tell the other participant (never the person who acted) about a booking status change."""
    message = _STATUS_MESSAGES.get(booking.status)
    if not message:
        return
    title = booking.service.title if booking.service else "Mentoring session"
    mentor_user_id = booking.mentor.user_id if booking.mentor else None
    recipients = {booking.entrepreneur_id, mentor_user_id} - {actor_id, None}
    for user_id in recipients:
        assert user_id is not None
        link = "/mentor" if user_id == mentor_user_id else "/mentors/bookings"
        await notify(db, user_id, "booking", message[0], message[1].format(title=title), link)


async def add_booking_review(
    db: AsyncSession,
    *,
    current_user: User,
    booking_id: uuid.UUID,
    data: BookingReviewRequest,
    ip: str | None = None,
    user_agent: str | None = None,
) -> BookingDetailResponse:
    """Submit rating and review for a completed mentoring session (PRD §5 F-041, §10 W-005, §13.2)."""
    from datetime import UTC, datetime

    booking_query = (
        select(Booking)
        .options(
            selectinload(Booking.service),
            selectinload(Booking.mentor).selectinload(MentorProfile.user),
            selectinload(Booking.entrepreneur),
            selectinload(Booking.payment),
            selectinload(Booking.review),
        )
        .where(Booking.id == booking_id)
    )
    result = await db.execute(booking_query)
    booking = result.scalar_one_or_none()

    if not booking:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Booking not found",
        )

    is_entrepreneur = booking.entrepreneur_id == current_user.id
    is_admin = current_user.role == "super_admin"

    if not (is_entrepreneur or is_admin):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: only the booking's entrepreneur or super admin can leave a review",
        )

    if booking.status != "completed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only completed bookings can be reviewed",
        )

    if booking.review is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This booking has already been reviewed",
        )

    if not booking.delivered:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A review can only be submitted for a delivered session where both parties attended.",
        )

    now = datetime.now(UTC)
    review = Review(
        id=uuid.uuid4(),
        booking_id=booking.id,
        mentor_id=booking.mentor_id,
        entrepreneur_id=booking.entrepreneur_id,
        rating=data.rating,
        comment=data.comment.strip() if data.comment else None,
        created_at=now,
    )
    db.add(review)
    booking.review = review

    old_status = booking.status
    booking.status = "reviewed"
    booking.updated_at = now

    # Recalculate mentor overall rating and review count
    mentor = booking.mentor
    old_rating = mentor.rating
    old_count = mentor.review_count
    new_count = old_count + 1
    new_rating = round(((old_rating * old_count) + data.rating) / new_count, 2)
    mentor.rating = new_rating
    mentor.review_count = new_count

    await record_audit_log(
        db=db,
        action="booking.reviewed",
        actor_id=current_user.id,
        actor_role=current_user.role,
        target_type="booking",
        target_id=str(booking.id),
        ip=ip,
        user_agent=user_agent,
        before={
            "status": old_status,
            "mentor_rating": old_rating,
            "mentor_review_count": old_count,
        },
        after={
            "status": "reviewed",
            "rating": data.rating,
            "mentor_rating": new_rating,
            "mentor_review_count": new_count,
        },
    )

    await db.commit()
    await db.refresh(booking)

    return _build_booking_detail_response(booking, current_user=current_user)


async def update_meeting_link(
    db: AsyncSession,
    *,
    current_user: User,
    booking_id: uuid.UUID,
    data: MeetingLinkUpdateRequest,
    ip: str | None = None,
    user_agent: str | None = None,
) -> BookingDetailResponse:
    """Mentor updates Google Meet/Zoom link or phone number for session fallback (v3 Phase 3)."""
    from datetime import UTC, datetime

    stmt = (
        select(Booking)
        .options(
            selectinload(Booking.service),
            selectinload(Booking.mentor).selectinload(MentorProfile.user),
            selectinload(Booking.entrepreneur),
            selectinload(Booking.payment),
            selectinload(Booking.review),
        )
        .where(Booking.id == booking_id)
    )
    res = await db.execute(stmt)
    booking = res.scalar_one_or_none()
    if not booking:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found")

    is_mentor = booking.mentor and booking.mentor.user_id == current_user.id
    is_admin = current_user.role == "super_admin"
    if not (is_mentor or is_admin):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only assigned mentor or admin can update meeting links",
        )

    if booking.status in ["cancelled", "declined"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot update meeting link for {booking.status} booking",
        )

    booking.meeting_url = data.meeting_url
    booking.phone_contact = data.phone_contact
    booking.updated_at = datetime.now(UTC)

    await record_audit_log(
        db=db,
        action="booking.meeting_link.updated",
        actor_id=current_user.id,
        actor_role=current_user.role,
        target_type="booking",
        target_id=str(booking.id),
        ip=ip,
        user_agent=user_agent,
        after={"meeting_url": data.meeting_url, "phone_contact": data.phone_contact},
    )

    await db.commit()
    await db.refresh(booking)
    return _build_booking_detail_response(booking, current_user=current_user)


async def upload_booking_receipt(
    db: AsyncSession,
    *,
    current_user: User,
    booking_id: uuid.UUID,
    data: ReceiptUploadRequest,
    ip: str | None = None,
    user_agent: str | None = None,
) -> BookingDetailResponse:
    """Mentee uploads receipt screenshot for manual payment mode (v3 Phase 3)."""
    from datetime import UTC, datetime

    stmt = (
        select(Booking)
        .options(
            selectinload(Booking.service),
            selectinload(Booking.mentor).selectinload(MentorProfile.user),
            selectinload(Booking.entrepreneur),
            selectinload(Booking.payment),
            selectinload(Booking.review),
        )
        .where(Booking.id == booking_id)
    )
    res = await db.execute(stmt)
    booking = res.scalar_one_or_none()
    if not booking:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found")

    is_mentee = booking.entrepreneur_id == current_user.id
    is_admin = current_user.role == "super_admin"
    if not (is_mentee or is_admin):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the booking entrepreneur or admin can upload a receipt",
        )

    if booking.payment_mode != "manual":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Receipt upload is only valid for bookings in manual payment mode",
        )

    now = datetime.now(UTC)
    booking.receipt_url = data.receipt_url
    booking.receipt_uploaded_at = now
    booking.receipt_status = "pending"
    booking.receipt_note = data.note
    booking.updated_at = now

    await record_audit_log(
        db=db,
        action="payment.receipt.uploaded",
        actor_id=current_user.id,
        actor_role=current_user.role,
        target_type="booking",
        target_id=str(booking.id),
        ip=ip,
        user_agent=user_agent,
        after={"receipt_url": data.receipt_url, "receipt_status": "pending"},
    )

    await db.commit()
    await db.refresh(booking)
    return _build_booking_detail_response(booking, current_user=current_user)


# ---------------------------------------------------------------------------
# Hunar v3 Phase 4: Agora RTC Token, Room Presence, Overlap & Summary Services
# ---------------------------------------------------------------------------
def _merge_intervals(
    intervals: list[tuple[datetime, datetime]],
) -> list[tuple[datetime, datetime]]:
    """Merge overlapping datetime intervals into disjoint intervals."""
    if not intervals:
        return []
    sorted_intervals = sorted(intervals, key=lambda x: x[0])
    merged = [sorted_intervals[0]]
    for current in sorted_intervals[1:]:
        prev_start, prev_end = merged[-1]
        if current[0] <= prev_end:
            merged[-1] = (prev_start, max(prev_end, current[1]))
        else:
            merged.append(current)
    return merged


def compute_verified_overlap_minutes(
    mentee_presences: list[SessionPresence],
    mentor_presences: list[SessionPresence],
    now: datetime,
) -> int:
    """Compute overlapping presence minutes where both mentor and mentee were simultaneously present."""
    if not mentee_presences or not mentor_presences:
        return 0

    mentee_intervals: list[tuple[datetime, datetime]] = []
    for p in mentee_presences:
        start = p.joined_at if p.joined_at.tzinfo else p.joined_at.replace(tzinfo=UTC)
        end = p.left_at if p.left_at else now
        if end.tzinfo is None:
            end = end.replace(tzinfo=UTC)
        if end > start:
            mentee_intervals.append((start, end))

    mentor_intervals: list[tuple[datetime, datetime]] = []
    for p in mentor_presences:
        start = p.joined_at if p.joined_at.tzinfo else p.joined_at.replace(tzinfo=UTC)
        end = p.left_at if p.left_at else now
        if end.tzinfo is None:
            end = end.replace(tzinfo=UTC)
        if end > start:
            mentor_intervals.append((start, end))

    merged_mentee = _merge_intervals(mentee_intervals)
    merged_mentor = _merge_intervals(mentor_intervals)

    total_overlap_seconds = 0.0
    for m_start, m_end in merged_mentee:
        for t_start, t_end in merged_mentor:
            overlap_start = max(m_start, t_start)
            overlap_end = min(m_end, t_end)
            if overlap_end > overlap_start:
                total_overlap_seconds += (overlap_end - overlap_start).total_seconds()

    return int(total_overlap_seconds // 60)


async def generate_room_token(
    db: AsyncSession,
    *,
    current_user: User,
    booking_id: uuid.UUID,
    ip: str | None = None,
    user_agent: str | None = None,
) -> RoomTokenResponse:
    """Generate short-lived Agora RTC room token within the allowed join window (Task 89)."""
    booking_query = (
        select(Booking)
        .options(
            selectinload(Booking.service),
            selectinload(Booking.mentor).selectinload(MentorProfile.user),
            selectinload(Booking.entrepreneur),
        )
        .where(Booking.id == booking_id)
    )
    result = await db.execute(booking_query)
    booking = result.scalar_one_or_none()

    if not booking:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found")

    # 1. Authorization: Only booking mentor, mentee, or super_admin
    is_mentee = booking.entrepreneur_id == current_user.id
    is_mentor = booking.mentor.user_id == current_user.id
    is_admin = current_user.role == "super_admin"

    if not (is_mentee or is_mentor or is_admin):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: only session participants can enter the room",
        )

    # 2. Status: Only accepted or scheduled
    if booking.status not in ("accepted", "scheduled"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot generate room token for booking in '{booking.status}' status",
        )

    # 3. Join window: 10 minutes before slot to 15 minutes after end
    if not booking.scheduled_at:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Session has not been scheduled yet",
        )

    sched = (
        booking.scheduled_at
        if booking.scheduled_at.tzinfo
        else booking.scheduled_at.replace(tzinfo=UTC)
    )
    now = datetime.now(UTC)
    duration_min = booking.service.duration_min if booking.service else 30

    window_start = sched - timedelta(minutes=10)
    window_end = sched + timedelta(minutes=duration_min + 15)

    if now < window_start:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Join window has not opened yet. You can join starting at {window_start.isoformat()}",
        )
    if now > window_end:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Join window has expired at {window_end.isoformat()}. The session has ended.",
        )

    # Token duration: remaining slot plus 5 min buffer
    remaining_sec = max(60, int((window_end - now).total_seconds())) + 300
    expires_at = now + timedelta(seconds=remaining_sec)

    channel_name = f"hunar-room-{booking.id}"
    uid = generate_rtc_uid(current_user.id)
    token, app_id = generate_rtc_token(channel_name, uid, expire_seconds=remaining_sec)

    # Automatically record presence join on token generation if not already active
    active_presence_stmt = select(SessionPresence).where(
        SessionPresence.booking_id == booking.id,
        SessionPresence.user_id == current_user.id,
        SessionPresence.left_at.is_(None),
    )
    res = await db.execute(active_presence_stmt)
    if not res.scalar_one_or_none():
        presence = SessionPresence(
            booking_id=booking.id,
            user_id=current_user.id,
            joined_at=now,
            source="client",
        )
        db.add(presence)

    await record_audit_log(
        db=db,
        action="session.token_generated",
        actor_id=current_user.id,
        actor_role=current_user.role,
        target_type="booking",
        target_id=str(booking.id),
        ip=ip,
        user_agent=user_agent,
        after={
            "channel_name": channel_name,
            "uid": uid,
            "expires_at": expires_at.isoformat(),
        },
    )

    await db.commit()

    return RoomTokenResponse(
        token=token,
        channel_name=channel_name,
        uid=uid,
        app_id=app_id,
        expires_at=expires_at,
        join_window_start=window_start,
        join_window_end=window_end,
    )


async def record_room_presence(
    db: AsyncSession,
    *,
    current_user: User,
    booking_id: uuid.UUID,
    data: PresenceActionRequest,
    ip: str | None = None,
    user_agent: str | None = None,
) -> SessionPresenceResponse:
    """Record participant join or leave and recompute verified overlapping minutes (Task 91)."""
    booking_query = (
        select(Booking)
        .options(
            selectinload(Booking.service),
            selectinload(Booking.mentor).selectinload(MentorProfile.user),
            selectinload(Booking.presence_logs),
        )
        .where(Booking.id == booking_id)
    )
    result = await db.execute(booking_query)
    booking = result.scalar_one_or_none()

    if not booking:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found")

    is_mentee = booking.entrepreneur_id == current_user.id
    is_mentor = booking.mentor.user_id == current_user.id
    is_admin = current_user.role == "super_admin"

    if not (is_mentee or is_mentor or is_admin):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: only session participants can record presence",
        )

    now = datetime.now(UTC)
    last_joined = now
    last_left = None

    if data.action == "join":
        # Check if already has an open presence record
        open_stmt = select(SessionPresence).where(
            SessionPresence.booking_id == booking.id,
            SessionPresence.user_id == current_user.id,
            SessionPresence.left_at.is_(None),
        )
        active = (await db.execute(open_stmt)).scalar_one_or_none()
        if not active:
            presence = SessionPresence(
                booking_id=booking.id,
                user_id=current_user.id,
                joined_at=now,
                source=data.source,
            )
            db.add(presence)
            last_joined = now
        else:
            last_joined = active.joined_at
    else:  # leave
        open_stmt = select(SessionPresence).where(
            SessionPresence.booking_id == booking.id,
            SessionPresence.user_id == current_user.id,
            SessionPresence.left_at.is_(None),
        )
        active = (await db.execute(open_stmt)).scalar_one_or_none()
        if active:
            active.left_at = now
            last_joined = active.joined_at
            last_left = now
        else:
            presence = SessionPresence(
                booking_id=booking.id,
                user_id=current_user.id,
                joined_at=now,
                left_at=now,
                source=data.source,
            )
            db.add(presence)
            last_left = now

    await db.flush()

    # Recompute verified overlap minutes
    all_presences_stmt = select(SessionPresence).where(SessionPresence.booking_id == booking.id)
    all_presences = (await db.execute(all_presences_stmt)).scalars().all()

    mentee_p = [p for p in all_presences if p.user_id == booking.entrepreneur_id]
    mentor_p = [p for p in all_presences if p.user_id == booking.mentor.user_id]

    overlap_minutes = compute_verified_overlap_minutes(mentee_p, mentor_p, now)
    booking.verified_minutes = overlap_minutes

    # Delivered rule: at least 50% of booked session duration
    duration_min = booking.service.duration_min if booking.service else 30
    half_time = 0.5 * duration_min

    if overlap_minutes >= half_time:
        booking.delivered = True
        booking.no_show = False
    else:
        booking.delivered = False
        if booking.scheduled_at:
            sched = (
                booking.scheduled_at
                if booking.scheduled_at.tzinfo
                else booking.scheduled_at.replace(tzinfo=UTC)
            )
            window_end = sched + timedelta(minutes=duration_min + 15)
            if now > window_end:
                booking.no_show = True

    await record_audit_log(
        db=db,
        action=f"session.presence.{data.action}",
        actor_id=current_user.id,
        actor_role=current_user.role,
        target_type="booking",
        target_id=str(booking.id),
        ip=ip,
        user_agent=user_agent,
        after={
            "action": data.action,
            "source": data.source,
            "verified_minutes": booking.verified_minutes,
            "delivered": booking.delivered,
            "no_show": booking.no_show,
        },
    )

    await db.commit()

    return SessionPresenceResponse(
        booking_id=booking.id,
        verified_minutes=booking.verified_minutes,
        delivered=booking.delivered,
        no_show=booking.no_show,
        last_action=data.action,
        joined_at=last_joined,
        left_at=last_left,
    )


async def get_room_status(
    db: AsyncSession,
    *,
    current_user: User,
    booking_id: uuid.UUID,
) -> SessionPresenceResponse:
    """Retrieve verified session presence and delivery status (Task 91)."""
    booking_query = (
        select(Booking)
        .options(selectinload(Booking.mentor).selectinload(MentorProfile.user))
        .where(Booking.id == booking_id)
    )
    result = await db.execute(booking_query)
    booking = result.scalar_one_or_none()

    if not booking:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found")

    is_mentee = booking.entrepreneur_id == current_user.id
    is_mentor = booking.mentor.user_id == current_user.id
    is_admin = current_user.role == "super_admin"

    if not (is_mentee or is_mentor or is_admin):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: only session participants can inspect room status",
        )

    last_stmt = (
        select(SessionPresence)
        .where(
            SessionPresence.booking_id == booking.id,
            SessionPresence.user_id == current_user.id,
        )
        .order_by(SessionPresence.joined_at.desc())
        .limit(1)
    )
    last_presence = (await db.execute(last_stmt)).scalar_one_or_none()

    now = datetime.now(UTC)
    joined_at = last_presence.joined_at if last_presence else now
    left_at = last_presence.left_at if last_presence else None
    last_action = "leave" if (last_presence and last_presence.left_at) else "join"

    return SessionPresenceResponse(
        booking_id=booking.id,
        verified_minutes=booking.verified_minutes,
        delivered=booking.delivered,
        no_show=booking.no_show,
        last_action=last_action,
        joined_at=joined_at,
        left_at=left_at,
    )


async def generate_and_save_session_summary(
    db: AsyncSession,
    *,
    current_user: User,
    booking_id: uuid.UUID,
    ip: str | None = None,
    user_agent: str | None = None,
) -> SessionSummaryResponse:
    """Trigger the SessionSummaryAgent to extract 3 to 5 action items from session notes (Task 94)."""
    booking_query = (
        select(Booking)
        .options(selectinload(Booking.mentor).selectinload(MentorProfile.user))
        .where(Booking.id == booking_id)
    )
    result = await db.execute(booking_query)
    booking = result.scalar_one_or_none()

    if not booking:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found")

    is_mentee = booking.entrepreneur_id == current_user.id
    is_mentor = booking.mentor.user_id == current_user.id
    is_admin = current_user.role == "super_admin"

    if not (is_mentee or is_mentor or is_admin):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: only session participants can generate summary",
        )

    if not booking.session_notes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot generate session summary: mentor session notes are empty",
        )

    action_items, gen_by = await run_session_summary_agent(
        db,
        booking_id=booking.id,
        session_notes=booking.session_notes,
        user_id=current_user.id,
    )
    booking.action_items = action_items
    booking.updated_at = datetime.now(UTC)

    await record_audit_log(
        db=db,
        action="booking.session_summary.generated",
        actor_id=current_user.id,
        actor_role=current_user.role,
        target_type="booking",
        target_id=str(booking.id),
        ip=ip,
        user_agent=user_agent,
        after={"generated_by": gen_by, "items_count": len(action_items)},
    )

    await db.commit()

    return SessionSummaryResponse(
        booking_id=booking.id,
        session_notes=booking.session_notes,
        action_items=[ActionItemItem(**item) for item in action_items],
        generated_by=gen_by,
    )


async def add_action_items_to_launch_plan(
    db: AsyncSession,
    *,
    current_user: User,
    booking_id: uuid.UUID,
    ip: str | None = None,
    user_agent: str | None = None,
) -> AddToPlanResponse:
    """Add session action items to the entrepreneur's launch plan with 1-click (Task 94)."""
    booking_query = (
        select(Booking).options(selectinload(Booking.service)).where(Booking.id == booking_id)
    )
    result = await db.execute(booking_query)
    booking = result.scalar_one_or_none()

    if not booking:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found")

    is_mentee = booking.entrepreneur_id == current_user.id
    is_admin = current_user.role == "super_admin"

    if not (is_mentee or is_admin):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the booking entrepreneur can add action items to her launch plan",
        )

    if not booking.action_items:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No action items found on this booking. Generate a session summary first.",
        )

    # Locate entrepreneur's business and active launch plan
    biz_stmt = select(Business).where(Business.owner_id == booking.entrepreneur_id)
    biz = (await db.execute(biz_stmt)).scalars().first()

    plan = None
    if biz:
        plan_stmt = (
            select(LaunchPlan)
            .where(LaunchPlan.business_id == biz.id)
            .order_by(LaunchPlan.created_at.desc())
        )
        plan = (await db.execute(plan_stmt)).scalars().first()

    if not plan:
        return AddToPlanResponse(
            added_count=0,
            plan_id=None,
            message="No active launch plan found to attach action items.",
        )

    # Add each action item as a PlanTask under category 'mentorship'
    count = 0
    now = datetime.now(UTC)
    for idx, item in enumerate(booking.action_items):
        title = item.get("title", f"Action Item {idx + 1}")
        desc = item.get("description", "")
        task = PlanTask(
            plan_id=plan.id,
            week=4,
            category="mentorship",
            order_index=idx,
            title=title[:255],
            description=desc,
            status="pending",
            created_at=now,
        )
        db.add(task)
        count += 1

    await record_audit_log(
        db=db,
        action="booking.action_items_added_to_plan",
        actor_id=current_user.id,
        actor_role=current_user.role,
        target_type="launch_plan",
        target_id=str(plan.id),
        ip=ip,
        user_agent=user_agent,
        after={"booking_id": str(booking.id), "added_count": count},
    )

    await db.commit()

    return AddToPlanResponse(
        added_count=count,
        plan_id=plan.id,
        message=f"{count} action items successfully added to your launch plan.",
    )


async def process_session_reminders(db: AsyncSession) -> dict[str, int]:
    """Dispatch automated reminders 24h and 15m before scheduled mentoring sessions (Task 93)."""
    now = datetime.now(UTC)
    in_24h = now + timedelta(hours=24)
    in_15m = now + timedelta(minutes=15)

    stmt = (
        select(Booking)
        .options(
            selectinload(Booking.service),
            selectinload(Booking.mentor).selectinload(MentorProfile.user),
            selectinload(Booking.entrepreneur),
        )
        .where(
            Booking.status.in_(["accepted", "scheduled"]),
            Booking.scheduled_at.is_not(None),
        )
    )
    bookings = (await db.execute(stmt)).scalars().all()

    reminders_24h = 0
    reminders_15m = 0

    for b in bookings:
        if b.scheduled_at is None:
            continue
        sched = b.scheduled_at if b.scheduled_at.tzinfo else b.scheduled_at.replace(tzinfo=UTC)
        # Users read times in Pakistan time, not UTC.
        sched_label = sched.astimezone(PAKISTAN).strftime("%I:%M %p")
        duration_min = b.service.duration_min if b.service else 30
        session_end = sched + timedelta(minutes=duration_min)

        # 24-hour reminder window (between 24h and 15m before)
        if sched <= in_24h and sched > in_15m and not b.reminder_24h_sent:
            b.reminder_24h_sent = True
            reminders_24h += 1
            # Send notifications
            await notify(
                db,
                b.entrepreneur_id,
                "booking",
                "Session in 24 Hours",
                f"Your mentoring session with {b.mentor.user.name} is tomorrow at {sched_label}.",
                f"/sessions/{b.id}",
            )
            await notify(
                db,
                b.mentor.user_id,
                "booking",
                "Session in 24 Hours",
                f"Your mentoring session with {b.entrepreneur.name} is tomorrow at {sched_label}.",
                f"/sessions/{b.id}",
            )

        # 15-minute reminder window (starting within 15 mins or active now)
        if sched <= in_15m and now <= session_end and not b.reminder_15m_sent:
            b.reminder_15m_sent = True
            reminders_15m += 1
            await notify(
                db,
                b.entrepreneur_id,
                "booking",
                "Session Starting in 15 Minutes",
                f"Your mentoring session with {b.mentor.user.name} is starting! Tap to join the room.",
                f"/sessions/{b.id}",
            )
            await notify(
                db,
                b.mentor.user_id,
                "booking",
                "Session Starting in 15 Minutes",
                f"Your mentoring session with {b.entrepreneur.name} is starting! Tap to join the room.",
                f"/sessions/{b.id}",
            )

    await db.commit()
    return {"reminders_24h_sent": reminders_24h, "reminders_15m_sent": reminders_15m}


async def get_agora_monthly_usage(db: AsyncSession) -> AgoraUsageResponse:
    """Compute estimated Agora RTC minutes consumed in the current calendar month (Task 92)."""
    now = datetime.now(UTC)
    current_month_str = now.strftime("%Y-%m")
    month_start = datetime(now.year, now.month, 1, 0, 0, 0, tzinfo=UTC)

    stmt = select(func.coalesce(func.sum(Booking.verified_minutes), 0)).where(
        Booking.created_at >= month_start
    )
    result = await db.execute(stmt)
    total_minutes = int(result.scalar() or 0)

    free_allowance = 10000
    percentage = round((total_minutes / free_allowance) * 100, 2)
    is_warning = percentage >= 70.0

    return AgoraUsageResponse(
        month=current_month_str,
        total_minutes_used=total_minutes,
        free_allowance_minutes=free_allowance,
        percentage_used=percentage,
        warning_threshold_percent=70.0,
        is_warning=is_warning,
    )
