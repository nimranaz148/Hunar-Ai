"""Booking and Payment routes (PRD §5 F-019, §10 W-005, §13.2)."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.dependencies import require_role
from app.core.database import get_db
from app.models.user import User
from app.schemas.booking import (
    AddToPlanResponse,
    BookingCreateRequest,
    BookingDetailResponse,
    BookingItemResponse,
    BookingReviewRequest,
    BookingUpdateRequest,
    MeetingLinkUpdateRequest,
    PaymentAccountsResponse,
    PresenceActionRequest,
    ReceiptUploadRequest,
    ReminderProcessResponse,
    RoomTokenResponse,
    SessionNotesCreateRequest,
    SessionPresenceResponse,
    SessionSummaryResponse,
)
from app.schemas.common import PaginatedResponse
from app.services.booking import (
    add_action_items_to_launch_plan,
    add_booking_review,
    add_session_notes,
    create_booking,
    generate_and_save_session_summary,
    generate_room_token,
    get_booking_by_id,
    get_payment_accounts,
    get_room_status,
    list_bookings,
    process_session_reminders,
    record_room_presence,
    update_booking,
    update_meeting_link,
    upload_booking_receipt,
)
from app.services.feature_flags import require_feature

bookings_router = APIRouter(
    prefix="/api/v1/bookings",
    tags=["bookings"],
)

# One shared instance so FastAPI resolves it once per request. It is listed before the
# feature-flag check, so an anonymous caller gets 401 before any flag lookup runs.
_BOOKER = require_role("entrepreneur", "super_admin")


@bookings_router.post(
    "",
    response_model=BookingDetailResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Book a mentor service (F-019)",
    dependencies=[
        Depends(_BOOKER),
        Depends(require_feature("mentor_marketplace", "Booking a mentor")),
    ],
)
async def book_mentor_service(
    data: BookingCreateRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(_BOOKER),
) -> BookingDetailResponse:
    """Create a new booking and hold simulated payment in escrow."""
    client_ip = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent")
    return await create_booking(
        db,
        current_user=current_user,
        data=data,
        ip=client_ip,
        user_agent=user_agent,
    )


@bookings_router.get(
    "",
    response_model=PaginatedResponse[BookingItemResponse],
    summary="List bookings (F-019, F-020)",
)
async def list_user_bookings(
    page: Annotated[int, Query(ge=1, description="Page number")] = 1,
    page_size: Annotated[int, Query(ge=1, le=100, description="Items per page")] = 20,
    status_filter: Annotated[
        str | None, Query(alias="status", description="Filter by booking status")
    ] = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("entrepreneur", "mentor", "super_admin")),
) -> PaginatedResponse[BookingItemResponse]:
    """Retrieve bookings scoped by participant role."""
    items, total = await list_bookings(
        db,
        current_user=current_user,
        page=page,
        page_size=page_size,
        status_filter=status_filter,
    )
    return PaginatedResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
    )


@bookings_router.get(
    "/payment-accounts",
    response_model=PaymentAccountsResponse,
    summary="Manual payment accounts (where to send a payment)",
)
async def read_payment_accounts(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role("entrepreneur", "super_admin")),
) -> PaymentAccountsResponse:
    return await get_payment_accounts(db)


@bookings_router.get(
    "/{booking_id}",
    response_model=BookingDetailResponse,
    summary="Get booking detail (F-019)",
)
async def get_booking_details(
    booking_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("entrepreneur", "mentor", "super_admin")),
) -> BookingDetailResponse:
    """Retrieve full detail of a booking if participant or super_admin."""
    return await get_booking_by_id(
        db,
        current_user=current_user,
        booking_id=booking_id,
    )


@bookings_router.patch(
    "/{booking_id}",
    response_model=BookingDetailResponse,
    summary="Update booking status or details (F-019, F-020)",
)
async def update_booking_details(
    booking_id: uuid.UUID,
    data: BookingUpdateRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("entrepreneur", "mentor", "super_admin")),
) -> BookingDetailResponse:
    """Update booking status (cancel, accept, complete) or notes."""
    client_ip = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent")
    return await update_booking(
        db,
        current_user=current_user,
        booking_id=booking_id,
        data=data,
        ip=client_ip,
        user_agent=user_agent,
    )


@bookings_router.post(
    "/{booking_id}/notes",
    response_model=BookingDetailResponse,
    summary="Add mentor session notes and complete session (F-027 / PRD §10 W-005, §13.2)",
)
async def submit_session_notes(
    booking_id: uuid.UUID,
    data: SessionNotesCreateRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("mentor", "super_admin")),
) -> BookingDetailResponse:
    """Submit post-session advisory notes. Automatically marks booking as completed and releases escrow payment."""
    client_ip = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent")
    return await add_session_notes(
        db,
        current_user=current_user,
        booking_id=booking_id,
        data=data,
        ip=client_ip,
        user_agent=user_agent,
    )


@bookings_router.post(
    "/{booking_id}/review",
    response_model=BookingDetailResponse,
    summary="Rate and review a completed mentoring session (F-041 / PRD §5, §10 W-005, §13.2)",
)
async def submit_booking_review(
    booking_id: uuid.UUID,
    data: BookingReviewRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("entrepreneur", "super_admin")),
) -> BookingDetailResponse:
    """Submit a 1-5 star review and optional comment for a completed mentoring session."""
    client_ip = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent")
    return await add_booking_review(
        db,
        current_user=current_user,
        booking_id=booking_id,
        data=data,
        ip=client_ip,
        user_agent=user_agent,
    )


# ---------------------------------------------------------------------------
# Task 88: Meeting-link Fallback (Hunar v3 Phase 3)
# ---------------------------------------------------------------------------
@bookings_router.patch(
    "/{booking_id}/meeting-link",
    response_model=BookingDetailResponse,
    summary="Update session meeting link and phone contact fallback (v3 Phase 3)",
)
async def update_booking_meeting_link(
    booking_id: uuid.UUID,
    data: MeetingLinkUpdateRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("mentor", "super_admin")),
) -> BookingDetailResponse:
    """Mentor updates external meeting URL (Google Meet / Zoom) or phone number fallback."""
    client_ip = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent")
    return await update_meeting_link(
        db,
        current_user=current_user,
        booking_id=booking_id,
        data=data,
        ip=client_ip,
        user_agent=user_agent,
    )


# ---------------------------------------------------------------------------
# Task 87: Manual Payment Receipt Upload (Hunar v3 Phase 3)
# ---------------------------------------------------------------------------
@bookings_router.post(
    "/{booking_id}/receipt",
    response_model=BookingDetailResponse,
    summary="Upload payment receipt for manual payment mode (v3 Phase 3)",
)
async def upload_payment_receipt(
    booking_id: uuid.UUID,
    data: ReceiptUploadRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("entrepreneur", "super_admin")),
) -> BookingDetailResponse:
    """Mentee submits screenshot URL / key of payment proof for admin review."""
    client_ip = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent")
    return await upload_booking_receipt(
        db,
        current_user=current_user,
        booking_id=booking_id,
        data=data,
        ip=client_ip,
        user_agent=user_agent,
    )


# ---------------------------------------------------------------------------
# Hunar v3 Phase 4: Agora Rooms, Presence, Summary, and Reminders
# ---------------------------------------------------------------------------
@bookings_router.post(
    "/{booking_id}/room/token",
    response_model=RoomTokenResponse,
    summary="Generate Agora RTC session token (v3 Phase 4 Task 89)",
)
async def get_booking_room_token(
    booking_id: uuid.UUID,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("entrepreneur", "mentor", "super_admin")),
) -> RoomTokenResponse:
    """Issue short-lived Agora RTC credentials strictly to booking participants within the join window."""
    client_ip = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent")
    return await generate_room_token(
        db,
        current_user=current_user,
        booking_id=booking_id,
        ip=client_ip,
        user_agent=user_agent,
    )


@bookings_router.post(
    "/{booking_id}/room/presence",
    response_model=SessionPresenceResponse,
    summary="Log room join or leave presence and compute verified minutes (v3 Phase 4 Task 91)",
)
async def post_room_presence(
    booking_id: uuid.UUID,
    data: PresenceActionRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("entrepreneur", "mentor", "super_admin")),
) -> SessionPresenceResponse:
    """Record live participant presence and recompute verified overlapping call minutes."""
    client_ip = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent")
    return await record_room_presence(
        db,
        current_user=current_user,
        booking_id=booking_id,
        data=data,
        ip=client_ip,
        user_agent=user_agent,
    )


@bookings_router.get(
    "/{booking_id}/room/status",
    response_model=SessionPresenceResponse,
    summary="Get room presence and delivery status (v3 Phase 4 Task 91)",
)
async def get_booking_room_status(
    booking_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("entrepreneur", "mentor", "super_admin")),
) -> SessionPresenceResponse:
    """Inspect participant presence, verified minutes, and delivery / no-show flag."""
    return await get_room_status(
        db,
        current_user=current_user,
        booking_id=booking_id,
    )


@bookings_router.post(
    "/{booking_id}/summary",
    response_model=SessionSummaryResponse,
    summary="Generate 3-5 action items from session notes via SessionSummaryAgent (v3 Phase 4 Task 94)",
)
async def trigger_session_summary(
    booking_id: uuid.UUID,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("mentor", "entrepreneur", "super_admin")),
) -> SessionSummaryResponse:
    """Run SessionSummaryAgent (with rule fallback) to extract actionable tasks for entrepreneur."""
    client_ip = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent")
    return await generate_and_save_session_summary(
        db,
        current_user=current_user,
        booking_id=booking_id,
        ip=client_ip,
        user_agent=user_agent,
    )


@bookings_router.post(
    "/{booking_id}/action-items/add-to-plan",
    response_model=AddToPlanResponse,
    summary="Add session action items to entrepreneur launch plan (v3 Phase 4 Task 94)",
)
async def add_action_items_to_plan(
    booking_id: uuid.UUID,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("entrepreneur", "super_admin")),
) -> AddToPlanResponse:
    """One-click addition of extracted session recommendations into the entrepreneur's launch plan."""
    client_ip = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent")
    return await add_action_items_to_launch_plan(
        db,
        current_user=current_user,
        booking_id=booking_id,
        ip=client_ip,
        user_agent=user_agent,
    )


@bookings_router.post(
    "/reminders/process",
    response_model=ReminderProcessResponse,
    summary="Process scheduled 24h and 15m session reminders (v3 Phase 4 Task 93)",
)
async def trigger_session_reminders(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("super_admin")),
) -> ReminderProcessResponse:
    """Scan upcoming sessions and dispatch 24h / 15m reminder notifications."""
    res = await process_session_reminders(db)
    return ReminderProcessResponse(
        reminders_24h_sent=res["reminders_24h_sent"],
        reminders_15m_sent=res["reminders_15m_sent"],
    )
