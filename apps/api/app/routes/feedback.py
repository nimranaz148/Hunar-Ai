"""API routes for feedback and client error reporting (v3 Phase 5 Tasks 97, 98)."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.dependencies import get_current_user, get_optional_current_user
from app.core.database import get_db
from app.models.user import User
from app.schemas.common import PaginatedResponse
from app.schemas.feedback import (
    ClientErrorCreateRequest,
    ClientErrorResponse,
    FeedbackCreateRequest,
    FeedbackResponse,
)
from app.services.feedback import (
    create_feedback,
    list_feedback,
    record_client_error,
)

feedback_router = APIRouter(prefix="/api/v1/feedback", tags=["feedback"])
system_router = APIRouter(prefix="/api/v1/system", tags=["system"])


@feedback_router.post(
    "",
    response_model=FeedbackResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Submit user feedback (v3 Phase 5 Task 97)",
)
async def submit_feedback(
    data: FeedbackCreateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> FeedbackResponse:
    """Submit post-session, Day 7, or general feedback."""
    return await create_feedback(db, current_user=current_user, data=data)


@feedback_router.get(
    "",
    response_model=PaginatedResponse[FeedbackResponse],
    summary="List feedback entries (v3 Phase 5 Task 97)",
)
async def get_feedback_list(
    context: Annotated[str | None, Query(description="Filter by context")] = None,
    min_rating: Annotated[
        int | None, Query(ge=1, le=5, description="Filter by minimum rating")
    ] = None,
    page: Annotated[int, Query(ge=1, description="Page number")] = 1,
    page_size: Annotated[int, Query(ge=1, le=100, description="Items per page")] = 20,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> PaginatedResponse[FeedbackResponse]:
    """List feedback entries. Super admins view all; regular users view own."""
    items, total = await list_feedback(
        db,
        current_user=current_user,
        context=context,
        min_rating=min_rating,
        page=page,
        page_size=page_size,
    )
    return PaginatedResponse[FeedbackResponse](
        items=items,
        total=total,
        page=page,
        page_size=page_size,
    )


@system_router.post(
    "/client-errors",
    response_model=ClientErrorResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Record client-side application error (v3 Phase 5 Task 98)",
)
async def log_client_error(
    data: ClientErrorCreateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User | None = Depends(get_optional_current_user),
) -> ClientErrorResponse:
    """Record an unhandled client error or frontend crash for pilot telemetry."""
    user_id = current_user.id if current_user else None
    return await record_client_error(db, user_id=user_id, data=data)
