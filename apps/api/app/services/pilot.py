"""Pilot instrumentation and funnel metrics service (v3 Phase 5 Task 96)."""

import uuid
from datetime import UTC, datetime

from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.booking import Booking
from app.models.business import Business
from app.models.chat import Conversation, ConversationParticipant, Message
from app.models.content import ContentCalendar, ContentItem
from app.models.feedback import ClientError, Feedback
from app.models.plan import LaunchPlan
from app.models.program import Program
from app.models.user import User
from app.schemas.admin import PilotDashboardResponse, PilotParticipantItem


async def get_pilot_dashboard(db: AsyncSession) -> PilotDashboardResponse:
    """Compute end-to-end conversion funnel and engagement stats for the pilot cohort."""
    # 1. Locate or create pilot cohort
    pilot_prog_query = select(Program).where(Program.is_pilot.is_(True))
    res = await db.execute(pilot_prog_query)
    pilot_program = res.scalars().first()

    if not pilot_program:
        # Check by invite code or create default pilot cohort
        code_query = select(Program).where(Program.invite_code == "PILOT2026")
        code_res = await db.execute(code_query)
        pilot_program = code_res.scalars().first()

        if not pilot_program:
            pilot_program = Program(
                id=uuid.uuid4(),
                name="Hunar Pilot Cohort 2026",
                invite_code="PILOT2026",
                is_pilot=True,
            )
            db.add(pilot_program)
            await db.commit()
            await db.refresh(pilot_program)
        elif not pilot_program.is_pilot:
            pilot_program.is_pilot = True
            await db.commit()
            await db.refresh(pilot_program)

    # 2. Fetch all entrepreneurs enrolled in the pilot program
    users_query = (
        select(User)
        .options(selectinload(User.program))
        .where(
            User.role == "entrepreneur",
            User.program_id == pilot_program.id,
        )
        .order_by(desc(User.created_at))
    )
    users_res = await db.execute(users_query)
    pilot_users = users_res.scalars().all()
    user_ids = [u.id for u in pilot_users]

    total_signed_up = len(pilot_users)
    plan_approved_count = 0
    first_post_count = 0
    first_session_booked_count = 0
    first_session_completed_count = 0

    participants: list[PilotParticipantItem] = []

    if user_ids:
        # 3. Batch query businesses
        biz_query = select(Business).where(Business.owner_id.in_(user_ids))
        biz_res = await db.execute(biz_query)
        businesses = {b.owner_id: b for b in biz_res.scalars().all()}
        biz_ids = [b.id for b in businesses.values()]

        # 4. Batch query approved launch plans
        plan_query = select(LaunchPlan.business_id).where(
            LaunchPlan.business_id.in_(biz_ids),
            LaunchPlan.status == "approved",
        )
        plan_res = await db.execute(plan_query)
        approved_biz_ids = set(plan_res.scalars().all())

        # 5. Batch query published content items
        post_query = (
            select(ContentCalendar.business_id, func.count(ContentItem.id))
            .join(ContentItem, ContentItem.calendar_id == ContentCalendar.id)
            .where(
                ContentCalendar.business_id.in_(biz_ids),
                ContentItem.status == "published",
            )
            .group_by(ContentCalendar.business_id)
        )
        post_res = await db.execute(post_query)
        posts_by_biz = dict(post_res.all())

        # 6. Batch query bookings (booked & completed)
        booking_query = (
            select(
                Booking.entrepreneur_id,
                func.count(Booking.id).label("total_booked"),
                func.count(Booking.id)
                .filter(Booking.status.in_(("completed", "reviewed")))
                .label("completed"),
            )
            .where(Booking.entrepreneur_id.in_(user_ids))
            .group_by(Booking.entrepreneur_id)
        )
        booking_res = await db.execute(booking_query)
        bookings_by_user = {row[0]: (row[1], row[2]) for row in booking_res.all()}

        # Build participant summaries and count funnel stages
        for u in pilot_users:
            b = businesses.get(u.id)
            is_plan_approved = b.id in approved_biz_ids if b else False
            posts_count = posts_by_biz.get(b.id, 0) if b else 0
            total_booked, total_completed = bookings_by_user.get(u.id, (0, 0))

            # Determine stage
            if total_completed > 0:
                stage = "session_completed"
            elif total_booked > 0:
                stage = "session_booked"
            elif posts_count > 0:
                stage = "first_post"
            elif is_plan_approved:
                stage = "plan_approved"
            else:
                stage = "signed_up"

            if is_plan_approved:
                plan_approved_count += 1
            if posts_count > 0:
                first_post_count += 1
            if total_booked > 0:
                first_session_booked_count += 1
            if total_completed > 0:
                first_session_completed_count += 1

            participants.append(
                PilotParticipantItem(
                    user_id=u.id,
                    name=u.name,
                    email=u.email,
                    business_name=b.name if b else None,
                    niche=b.niche if b else None,
                    city=b.city if b else None,
                    stage=stage,
                    plan_approved=is_plan_approved,
                    posts_published=posts_count,
                    sessions_booked=total_booked,
                    sessions_completed=total_completed,
                    joined_at=u.created_at or datetime.now(UTC),
                )
            )

    # 7. Messages sent by pilot users
    if user_ids:
        msg_query = select(func.count(Message.id)).where(Message.sender_id.in_(user_ids))
        msg_res = await db.execute(msg_query)
        total_messages_sent = msg_res.scalar() or 0
    else:
        total_messages_sent = 0

    # 8. Support chats involving pilot users
    if user_ids:
        support_query = (
            select(func.count(func.distinct(Conversation.id)))
            .join(
                ConversationParticipant, ConversationParticipant.conversation_id == Conversation.id
            )
            .where(
                Conversation.type == "support",
                ConversationParticipant.user_id.in_(user_ids),
            )
        )
        support_res = await db.execute(support_query)
        support_chats_opened = support_res.scalar() or 0
    else:
        support_chats_opened = 0

    # 9. Client errors count
    error_count_query = select(func.count(ClientError.id))
    error_count_res = await db.execute(error_count_query)
    error_count = error_count_res.scalar() or 0

    # 10. Feedback count & average rating
    feedback_query = select(
        func.count(Feedback.id),
        func.avg(Feedback.rating),
    )
    if user_ids:
        feedback_query = feedback_query.where(Feedback.user_id.in_(user_ids))
    feedback_res = await db.execute(feedback_query)
    row = feedback_res.one()
    feedback_count = row[0] or 0
    avg_feedback_rating = round(float(row[1]), 1) if row[1] is not None else 0.0

    return PilotDashboardResponse(
        program_id=pilot_program.id,
        program_name=pilot_program.name,
        invite_code=pilot_program.invite_code or "PILOT2026",
        total_signed_up=total_signed_up,
        plan_approved_count=plan_approved_count,
        first_post_count=first_post_count,
        first_session_booked_count=first_session_booked_count,
        first_session_completed_count=first_session_completed_count,
        total_messages_sent=total_messages_sent,
        support_chats_opened=support_chats_opened,
        error_count=error_count,
        feedback_count=feedback_count,
        avg_feedback_rating=avg_feedback_rating,
        participants=participants,
    )
