"""Feedback and Client Error services for pilot monitoring (v3 Phase 5)."""

import uuid
from datetime import UTC, datetime

from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.feedback import ClientError, Feedback
from app.models.user import User
from app.schemas.feedback import (
    ClientErrorCreateRequest,
    ClientErrorResponse,
    FeedbackCreateRequest,
    FeedbackResponse,
)


async def create_feedback(
    db: AsyncSession,
    *,
    current_user: User,
    data: FeedbackCreateRequest,
) -> FeedbackResponse:
    """Submit a feedback entry from an authenticated user."""
    entry = Feedback(
        id=uuid.uuid4(),
        user_id=current_user.id,
        booking_id=data.booking_id,
        context=data.context,
        rating=data.rating,
        text=data.text.strip() if data.text else None,
        created_at=datetime.now(UTC),
    )
    db.add(entry)
    await db.commit()
    await db.refresh(entry)

    return FeedbackResponse(
        id=entry.id,
        user_id=entry.user_id,
        user_name=current_user.name,
        booking_id=entry.booking_id,
        context=entry.context,
        rating=entry.rating,
        text=entry.text,
        created_at=entry.created_at,
    )


async def list_feedback(
    db: AsyncSession,
    *,
    current_user: User,
    context: str | None = None,
    min_rating: int | None = None,
    page: int = 1,
    page_size: int = 20,
) -> tuple[list[FeedbackResponse], int]:
    """List feedback. Super Admins see all feedback; regular users see only their own."""
    query = select(Feedback).options(selectinload(Feedback.user))

    if current_user.role != "super_admin":
        query = query.where(Feedback.user_id == current_user.id)

    if context:
        query = query.where(Feedback.context == context)
    if min_rating:
        query = query.where(Feedback.rating >= min_rating)

    # Count
    count_query = select(func.count()).select_from(query.subquery())
    count_res = await db.execute(count_query)
    total = count_res.scalar() or 0

    # Paged query
    query = (
        query.order_by(desc(Feedback.created_at)).offset((page - 1) * page_size).limit(page_size)
    )
    res = await db.execute(query)
    records = res.scalars().all()

    items = [
        FeedbackResponse(
            id=r.id,
            user_id=r.user_id,
            user_name=r.user.name if r.user else "User",
            booking_id=r.booking_id,
            context=r.context,
            rating=r.rating,
            text=r.text,
            created_at=r.created_at,
        )
        for r in records
    ]
    return items, total


async def record_client_error(
    db: AsyncSession,
    *,
    user_id: uuid.UUID | None,
    data: ClientErrorCreateRequest,
) -> ClientErrorResponse:
    """Record an unhandled client error or crash trace."""
    entry = ClientError(
        id=uuid.uuid4(),
        user_id=user_id,
        message=data.message,
        stack=data.stack,
        url=data.url,
        user_agent=data.user_agent,
        created_at=datetime.now(UTC),
    )
    db.add(entry)
    await db.commit()
    await db.refresh(entry)

    return ClientErrorResponse(
        id=entry.id,
        user_id=entry.user_id,
        message=entry.message,
        stack=entry.stack,
        url=entry.url,
        user_agent=entry.user_agent,
        created_at=entry.created_at,
    )


async def list_client_errors(
    db: AsyncSession,
    *,
    page: int = 1,
    page_size: int = 50,
) -> tuple[list[ClientErrorResponse], int]:
    """List captured client-side errors for Super Admin monitoring."""
    query = select(ClientError)

    count_query = select(func.count()).select_from(query.subquery())
    count_res = await db.execute(count_query)
    total = count_res.scalar() or 0

    query = (
        query.order_by(desc(ClientError.created_at))
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    res = await db.execute(query)
    records = res.scalars().all()

    items = [
        ClientErrorResponse(
            id=r.id,
            user_id=r.user_id,
            message=r.message,
            stack=r.stack,
            url=r.url,
            user_agent=r.user_agent,
            created_at=r.created_at,
        )
        for r in records
    ]
    return items, total
