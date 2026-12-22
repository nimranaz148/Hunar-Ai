"""Messaging routes: conversations, messages, live stream, blocks, reports, admin review (v3 P2)."""

import uuid
from typing import Literal

from fastapi import APIRouter, Depends, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.dependencies import require_role
from app.core.database import get_db
from app.models.user import User
from app.schemas.chat import (
    AccessLogRow,
    AdminConversationStatusRequest,
    AdminStartConversationRequest,
    BlockedUser,
    BlockRequest,
    BroadcastRequest,
    BroadcastResponse,
    ChatUnreadCountResponse,
    ConversationSummary,
    DataRequest,
    DataRequestResponse,
    MessageOut,
    MessagePage,
    ReportOut,
    ReportRequest,
    ResolveReportRequest,
    SendMessageRequest,
)
from app.services import chat, chat_admin
from app.services.feature_flags import require_feature

ANY_ROLE = require_role("entrepreneur", "mentor", "super_admin")
CHAT_ON = Depends(require_feature("chat", "Messages"))

router = APIRouter(prefix="/api/v1", tags=["Messages"], dependencies=[CHAT_ON])
admin_router = APIRouter(
    prefix="/api/v1/admin/chat",
    tags=["Admin Messages"],
    dependencies=[CHAT_ON, Depends(require_role("super_admin"))],
)


@router.get("/conversations", response_model=list[ConversationSummary])
async def list_my_conversations(
    db: AsyncSession = Depends(get_db), user: User = Depends(ANY_ROLE)
) -> list[ConversationSummary]:
    """Her conversations, newest first, with unread counts."""
    return await chat.list_conversations(db, user)


@router.get("/conversations/unread-count", response_model=ChatUnreadCountResponse)
async def unread_count(
    db: AsyncSession = Depends(get_db), user: User = Depends(ANY_ROLE)
) -> ChatUnreadCountResponse:
    return ChatUnreadCountResponse(count=await chat.unread_total(db, user))


@router.post("/conversations/support", response_model=ConversationSummary)
async def contact_support(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_role("entrepreneur", "mentor")),
) -> ConversationSummary:
    """Open (or reopen) her support chat with the Hunar team."""
    return await chat.open_support_conversation(db, user)


@router.post("/bookings/{booking_id}/conversation", response_model=ConversationSummary)
async def booking_conversation(
    booking_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_role("entrepreneur", "mentor")),
) -> ConversationSummary:
    """The chat for one accepted booking. Only its mentor and mentee can open it."""
    return await chat.open_booking_conversation(db, booking_id, user)


@router.get("/conversations/{conversation_id}", response_model=ConversationSummary)
async def get_conversation(
    conversation_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(ANY_ROLE),
) -> ConversationSummary:
    conversation = await chat._conversation(db, conversation_id)
    if user.role != "super_admin":
        await chat._require_participant(db, conversation, user)
    return await chat.summarize(db, conversation, user)


@router.get("/conversations/{conversation_id}/messages", response_model=MessagePage)
async def get_messages(
    conversation_id: uuid.UUID,
    before: int | None = Query(default=None, description="Load messages older than this id."),
    limit: int = Query(default=50, ge=1, le=100),
    reason: str | None = Query(
        default=None,
        max_length=1000,
        description="Admins only, for a conversation they are not part of. The read is logged.",
    ),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(ANY_ROLE),
) -> MessagePage:
    return await chat.get_messages(db, conversation_id, user, before, limit, reason)


@router.post(
    "/conversations/{conversation_id}/messages",
    response_model=MessageOut,
    status_code=status.HTTP_201_CREATED,
)
async def send_message(
    conversation_id: uuid.UUID,
    payload: SendMessageRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(ANY_ROLE),
) -> MessageOut:
    """20 messages a minute; contacts are masked in booking chats until payment."""
    return await chat.send_message(db, conversation_id, user, payload.body)


@router.post("/conversations/{conversation_id}/read", status_code=status.HTTP_204_NO_CONTENT)
async def mark_read(
    conversation_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(ANY_ROLE),
) -> None:
    await chat.mark_read(db, conversation_id, user)


@router.get("/conversations/{conversation_id}/stream")
async def stream(
    conversation_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(ANY_ROLE),
) -> StreamingResponse:
    """Server-sent events: one `data:` frame per new message (send with POST)."""
    frames = await chat.stream_conversation(db, conversation_id, user)
    return StreamingResponse(
        frames,
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.get("/blocks", response_model=list[BlockedUser])
async def list_blocks(
    db: AsyncSession = Depends(get_db), user: User = Depends(ANY_ROLE)
) -> list[BlockedUser]:
    return [BlockedUser(user_id=i, name=n) for i, n in await chat.list_blocks(db, user)]


@router.post("/blocks", status_code=status.HTTP_204_NO_CONTENT)
async def block(
    payload: BlockRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_role("entrepreneur", "mentor")),
) -> None:
    """Ends messaging between the two of them in every shared conversation."""
    await chat.block_user(db, user, payload.user_id)


@router.delete("/blocks/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def unblock(
    user_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_role("entrepreneur", "mentor")),
) -> None:
    await chat.unblock_user(db, user, user_id)


@router.post("/reports", response_model=ReportOut, status_code=status.HTTP_201_CREATED)
async def report(
    payload: ReportRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_role("entrepreneur", "mentor")),
) -> ReportOut:
    created = await chat.report_conversation(
        db, user, payload.conversation_id, payload.message_id, payload.reason
    )
    return await chat_admin._report_out(db, created)


@router.post("/account/data-request", response_model=DataRequestResponse)
async def data_request(
    payload: DataRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_role("entrepreneur", "mentor")),
) -> DataRequestResponse:
    """Ask Hunar to delete or export her account data."""
    return await chat_admin.request_account_data(db, user, payload)


# ----------------------------------------------------------------------------- admin


@admin_router.get("/conversations", response_model=list[ConversationSummary])
async def admin_conversations(
    type_filter: Literal["booking", "support", "announcement"] | None = Query(
        default=None, alias="type"
    ),
    status_filter: Literal["open", "resolved", "closed"] | None = Query(
        default=None, alias="status"
    ),
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_role("super_admin")),
) -> list[ConversationSummary]:
    """Every conversation of both roles. Opening one you are not part of asks for a reason."""
    return await chat_admin.admin_list_conversations(db, admin, type_filter, status_filter)


@admin_router.post("/conversations", response_model=ConversationSummary)
async def admin_start(
    payload: AdminStartConversationRequest,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_role("super_admin")),
) -> ConversationSummary:
    return await chat_admin.admin_start_conversation(db, admin, payload.user_id, payload.body)


@admin_router.patch("/conversations/{conversation_id}", response_model=ConversationSummary)
async def admin_status(
    conversation_id: uuid.UUID,
    payload: AdminConversationStatusRequest,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_role("super_admin")),
) -> ConversationSummary:
    return await chat_admin.admin_set_status(db, admin, conversation_id, payload.status)


@admin_router.get("/reports", response_model=list[ReportOut])
async def admin_reports(
    status_filter: Literal["open", "resolved"] | None = Query(default="open", alias="status"),
    db: AsyncSession = Depends(get_db),
) -> list[ReportOut]:
    return await chat_admin.list_reports(db, status_filter)


@admin_router.post("/reports/{report_id}/resolve", response_model=ReportOut)
async def admin_resolve(
    report_id: uuid.UUID,
    payload: ResolveReportRequest,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_role("super_admin")),
) -> ReportOut:
    return await chat_admin.resolve_report(db, admin, report_id, payload)


@admin_router.post("/broadcast", response_model=BroadcastResponse)
async def admin_broadcast(
    payload: BroadcastRequest,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_role("super_admin")),
) -> BroadcastResponse:
    return await chat_admin.broadcast(db, admin, payload)


@admin_router.get("/access-log", response_model=list[AccessLogRow])
async def admin_access_log(
    conversation_id: uuid.UUID | None = None,
    db: AsyncSession = Depends(get_db),
) -> list[AccessLogRow]:
    return await chat_admin.access_log(db, conversation_id)
