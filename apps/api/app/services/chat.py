"""In-house messaging (v3 P2, ADR 0003).

Messages live behind the ChatProvider interface so another provider (for example Agora Chat)
could replace the in-house one without touching the routes or screens. The API owns every
rule: who may read or write, blocks, rate limits, contact masking before payment, read-only
booking chats, batched notifications and audited admin review.

Live delivery uses an in-memory pub/sub, which is enough for one API instance. Move it to
Redis (or Postgres LISTEN/NOTIFY) before running more than one instance.
"""

import asyncio
import json
import re
import uuid
from collections import defaultdict
from collections.abc import AsyncIterator
from datetime import UTC, datetime, timedelta
from typing import Protocol

from fastapi import HTTPException, status
from sqlalchemy import and_, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit_log
from app.models.booking import Booking
from app.models.chat import (
    AdminChatAccessLog,
    Block,
    Conversation,
    ConversationParticipant,
    Message,
    Report,
)
from app.models.mentor import MentorProfile, MentorService
from app.models.user import User
from app.schemas.chat import (
    ConversationSummary,
    MessageOut,
    MessagePage,
    ParticipantInfo,
)
from app.services.notification import notify

MAX_PER_MINUTE = 20
READ_ONLY_AFTER = timedelta(days=14)
NOTIFY_EVERY = timedelta(minutes=5)
OPEN_BOOKING_STATUSES = {"accepted", "scheduled", "completed", "reviewed"}
PAID = {"held", "released"}

MASK_NOTICE = "Kept inside Hunar so payment protection and refunds apply."
PHONE_RE = re.compile(r"(?:\+?92|0)[\s-]?3\d{2}[\s-]?\d{3}[\s-]?\d{4}|\b\d{10,13}\b")
LINK_RE = re.compile(
    r"(?:https?://|www\.)\S+|\b(?:wa\.me|t\.me|instagram\.com|facebook\.com)/\S*|"
    r"\b[\w.+-]+@[\w-]+\.[\w.]+\b",
    re.IGNORECASE,
)


def mask_contacts(body: str) -> str:
    """Hide phone numbers, links and emails (used before a booking is paid)."""
    return LINK_RE.sub("[link hidden]", PHONE_RE.sub("[number hidden]", body))


# ----------------------------------------------------------------------------- live delivery


class _PubSub:
    def __init__(self) -> None:
        self._subscribers: dict[uuid.UUID, set[asyncio.Queue[str]]] = defaultdict(set)

    def publish(self, conversation_id: uuid.UUID, payload: str) -> None:
        for queue in list(self._subscribers.get(conversation_id, ())):
            queue.put_nowait(payload)

    async def subscribe(self, conversation_id: uuid.UUID) -> AsyncIterator[str]:
        queue: asyncio.Queue[str] = asyncio.Queue()
        self._subscribers[conversation_id].add(queue)
        try:
            while True:
                try:
                    yield await asyncio.wait_for(queue.get(), timeout=20)
                except TimeoutError:
                    yield ""  # keep-alive tick
        finally:
            self._subscribers[conversation_id].discard(queue)


pubsub = _PubSub()


class ChatProvider(Protocol):
    async def send(
        self, db: AsyncSession, conversation: Conversation, sender: User, body: str, kind: str
    ) -> Message: ...

    async def list_messages(
        self, db: AsyncSession, conversation_id: uuid.UUID, before: int | None, limit: int
    ) -> list[Message]: ...

    def stream(self, conversation_id: uuid.UUID) -> AsyncIterator[str]: ...

    async def mark_read(
        self, db: AsyncSession, conversation_id: uuid.UUID, user_id: uuid.UUID
    ) -> None: ...


class InHouseChatProvider:
    """Messages stored in Postgres and pushed to open streams."""

    async def send(
        self, db: AsyncSession, conversation: Conversation, sender: User, body: str, kind: str
    ) -> Message:
        message = Message(
            conversation_id=conversation.id,
            sender_id=sender.id,
            body=body,
            kind=kind,
            created_at=datetime.now(UTC),
        )
        db.add(message)
        conversation.last_message_at = message.created_at
        conversation.updated_at = message.created_at
        await db.flush()
        out = _message_out(message, sender.name)
        pubsub.publish(conversation.id, out.model_dump_json())
        return message

    async def list_messages(
        self, db: AsyncSession, conversation_id: uuid.UUID, before: int | None, limit: int
    ) -> list[Message]:
        stmt = select(Message).where(
            Message.conversation_id == conversation_id, Message.deleted_at.is_(None)
        )
        if before is not None:
            stmt = stmt.where(Message.id < before)
        rows = (await db.execute(stmt.order_by(Message.id.desc()).limit(limit))).scalars().all()
        return list(reversed(rows))

    def stream(self, conversation_id: uuid.UUID) -> AsyncIterator[str]:
        return pubsub.subscribe(conversation_id)

    async def mark_read(
        self, db: AsyncSession, conversation_id: uuid.UUID, user_id: uuid.UUID
    ) -> None:
        latest = (
            await db.execute(
                select(func.max(Message.id)).where(Message.conversation_id == conversation_id)
            )
        ).scalar()
        participant = await db.get(ConversationParticipant, (conversation_id, user_id))
        if participant is not None and latest is not None:
            participant.last_read_message_id = int(latest)


chat_provider: ChatProvider = InHouseChatProvider()


# ----------------------------------------------------------------------------- helpers


def _message_out(message: Message, sender_name: str | None) -> MessageOut:
    return MessageOut(
        id=message.id,
        conversation_id=message.conversation_id,
        sender_id=message.sender_id,
        sender_name=sender_name,
        body=message.body,
        kind=message.kind,
        created_at=message.created_at,
    )


async def _conversation(db: AsyncSession, conversation_id: uuid.UUID) -> Conversation:
    conversation = await db.get(Conversation, conversation_id)
    if conversation is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Conversation not found.")
    return conversation


async def _participant_ids(db: AsyncSession, conversation_id: uuid.UUID) -> list[uuid.UUID]:
    rows = await db.execute(
        select(ConversationParticipant.user_id).where(
            ConversationParticipant.conversation_id == conversation_id
        )
    )
    return list(rows.scalars())


async def _is_participant(
    db: AsyncSession, conversation_id: uuid.UUID, user_id: uuid.UUID
) -> bool:
    return await db.get(ConversationParticipant, (conversation_id, user_id)) is not None


async def _require_participant(db: AsyncSession, conversation: Conversation, user: User) -> None:
    if not await _is_participant(db, conversation.id, user.id):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You are not part of this conversation.")


async def _booking_for(db: AsyncSession, conversation: Conversation) -> Booking | None:
    if conversation.booking_id is None:
        return None
    return await db.get(Booking, conversation.booking_id)


def _booking_read_only(booking: Booking | None, now: datetime) -> bool:
    if booking is None:
        return False
    if booking.status in {"cancelled", "declined"}:
        return True
    if booking.status in {"completed", "reviewed"}:
        ended = booking.scheduled_at or booking.updated_at or booking.created_at
        return ended is not None and ended + READ_ONLY_AFTER < now
    return False


async def _booking_paid(db: AsyncSession, booking: Booking | None) -> bool:
    if booking is None:
        return True
    from app.models.booking import PaymentSim

    payment = (
        await db.execute(select(PaymentSim).where(PaymentSim.booking_id == booking.id))
    ).scalar_one_or_none()
    return payment is not None and payment.status in PAID


async def _blocked_between(db: AsyncSession, a: uuid.UUID, others: list[uuid.UUID]) -> bool:
    if not others:
        return False
    row = (
        await db.execute(
            select(Block.blocker_id).where(
                or_(
                    and_(Block.blocker_id == a, Block.blocked_id.in_(others)),
                    and_(Block.blocked_id == a, Block.blocker_id.in_(others)),
                )
            )
        )
    ).first()
    return row is not None


async def _can_reply(
    db: AsyncSession, conversation: Conversation, user: User, now: datetime
) -> tuple[bool, str | None]:
    if conversation.type == "announcement":
        return user.role == "super_admin", "Announcements are one-way."
    if conversation.status == "closed":
        return False, "This conversation is closed."
    booking = await _booking_for(db, conversation)
    if _booking_read_only(booking, now):
        return False, "This session chat is read-only now."
    others = [p for p in await _participant_ids(db, conversation.id) if p != user.id]
    if await _blocked_between(db, user.id, others):
        return False, "Messaging is blocked between you and this person."
    if booking is not None and not await _booking_paid(db, booking):
        return True, f"Phone numbers and links are hidden until payment. {MASK_NOTICE}"
    return True, None


async def _notify_new_message(
    db: AsyncSession, conversation: Conversation, sender: User, now: datetime
) -> None:
    """At most one notification per conversation per five minutes for each other participant."""
    rows = (
        await db.execute(
            select(ConversationParticipant).where(
                ConversationParticipant.conversation_id == conversation.id,
                ConversationParticipant.user_id != sender.id,
            )
        )
    ).scalars()
    for participant in rows:
        if participant.muted:
            continue
        if participant.last_notified_at and participant.last_notified_at > now - NOTIFY_EVERY:
            continue
        participant.last_notified_at = now
        await notify(
            db,
            participant.user_id,
            "message",
            f"New message from {sender.name}",
            "Open Messages to read and reply.",
            link=f"/messages/{conversation.id}",
        )


async def _title_for(db: AsyncSession, conversation: Conversation, viewer: User) -> str:
    if conversation.title:
        return conversation.title
    if conversation.type == "support":
        return "Hunar support"
    return "Conversation"


async def _participants(db: AsyncSession, conversation_id: uuid.UUID) -> list[ParticipantInfo]:
    rows = await db.execute(
        select(User.id, User.name, User.role)
        .join(ConversationParticipant, ConversationParticipant.user_id == User.id)
        .where(ConversationParticipant.conversation_id == conversation_id)
    )
    return [ParticipantInfo(user_id=r.id, name=r.name, role=r.role) for r in rows]


async def _unread(db: AsyncSession, conversation_id: uuid.UUID, user_id: uuid.UUID) -> int:
    participant = await db.get(ConversationParticipant, (conversation_id, user_id))
    if participant is None:
        return 0
    stmt = select(func.count(Message.id)).where(
        Message.conversation_id == conversation_id,
        or_(Message.sender_id.is_(None), Message.sender_id != user_id),
    )
    if participant.last_read_message_id is not None:
        stmt = stmt.where(Message.id > participant.last_read_message_id)
    return int((await db.execute(stmt)).scalar() or 0)


async def summarize(
    db: AsyncSession, conversation: Conversation, viewer: User
) -> ConversationSummary:
    now = datetime.now(UTC)
    last = (
        await db.execute(
            select(Message)
            .where(Message.conversation_id == conversation.id)
            .order_by(Message.id.desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    participants = await _participants(db, conversation.id)
    names = {p.user_id: p.name for p in participants}
    can_reply, notice = await _can_reply(db, conversation, viewer, now)
    return ConversationSummary(
        id=conversation.id,
        type=conversation.type,
        status=conversation.status,
        title=await _title_for(db, conversation, viewer),
        booking_id=conversation.booking_id,
        participants=participants,
        last_message=_message_out(last, names.get(last.sender_id) if last.sender_id else None)
        if last
        else None,
        last_message_at=conversation.last_message_at,
        unread_count=await _unread(db, conversation.id, viewer.id),
        can_reply=can_reply,
        notice=notice,
    )


async def _add_participants(
    db: AsyncSession, conversation: Conversation, user_ids: list[uuid.UUID]
) -> None:
    for user_id in dict.fromkeys(user_ids):
        db.add(ConversationParticipant(conversation_id=conversation.id, user_id=user_id))
    await db.flush()


async def _active_admin_ids(db: AsyncSession) -> list[uuid.UUID]:
    rows = await db.execute(
        select(User.id).where(User.role == "super_admin", User.status == "active")
    )
    return list(rows.scalars())


# ----------------------------------------------------------------------------- user actions


async def list_conversations(db: AsyncSession, user: User) -> list[ConversationSummary]:
    rows = (
        await db.execute(
            select(Conversation)
            .join(
                ConversationParticipant, ConversationParticipant.conversation_id == Conversation.id
            )
            .where(ConversationParticipant.user_id == user.id)
            .order_by(func.coalesce(Conversation.last_message_at, Conversation.created_at).desc())
        )
    ).scalars()
    return [await summarize(db, c, user) for c in rows]


async def unread_total(db: AsyncSession, user: User) -> int:
    ids = (
        await db.execute(
            select(ConversationParticipant.conversation_id).where(
                ConversationParticipant.user_id == user.id
            )
        )
    ).scalars()
    return sum([await _unread(db, cid, user.id) for cid in ids])


async def open_booking_conversation(
    db: AsyncSession, booking_id: uuid.UUID, user: User
) -> ConversationSummary:
    """Get or create the chat for one booking. Only its mentor and mentee, once accepted."""
    booking = await db.get(Booking, booking_id)
    if booking is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Booking not found.")
    mentor = await db.get(MentorProfile, booking.mentor_id)
    mentor_user_id = mentor.user_id if mentor else None
    if user.id not in {booking.entrepreneur_id, mentor_user_id}:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You are not part of this booking.")
    if booking.status not in OPEN_BOOKING_STATUSES:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Chat opens once the mentor accepts the booking."
        )
    conversation = await ensure_booking_conversation(db, booking)
    await db.commit()
    return await summarize(db, conversation, user)


async def ensure_booking_conversation(db: AsyncSession, booking: Booking) -> Conversation:
    existing = (
        await db.execute(select(Conversation).where(Conversation.booking_id == booking.id))
    ).scalar_one_or_none()
    if existing is not None:
        return existing
    mentor = await db.get(MentorProfile, booking.mentor_id)
    service = await db.get(MentorService, booking.service_id)
    conversation = Conversation(
        id=uuid.uuid4(),
        type="booking",
        booking_id=booking.id,
        status="open",
        title=service.title if service else "Mentoring session",
        created_at=datetime.now(UTC),
    )
    db.add(conversation)
    await db.flush()
    members = [booking.entrepreneur_id] + ([mentor.user_id] if mentor else [])
    await _add_participants(db, conversation, members)
    return conversation


async def open_support_conversation(db: AsyncSession, user: User) -> ConversationSummary:
    """Her one support thread with the Hunar admins; reopened if it was resolved."""
    if user.role == "super_admin":
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, "Admins answer support chats from the inbox."
        )
    existing = (
        await db.execute(
            select(Conversation)
            .join(
                ConversationParticipant, ConversationParticipant.conversation_id == Conversation.id
            )
            .where(Conversation.type == "support", ConversationParticipant.user_id == user.id)
            .order_by(Conversation.created_at.desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    if existing is not None:
        if existing.status == "resolved":
            existing.status = "open"
            existing.updated_at = datetime.now(UTC)
        await db.commit()
        return await summarize(db, existing, user)
    conversation = Conversation(
        id=uuid.uuid4(),
        type="support",
        status="open",
        title=None,
        created_by=user.id,
        created_at=datetime.now(UTC),
    )
    db.add(conversation)
    await db.flush()
    await _add_participants(db, conversation, [user.id, *await _active_admin_ids(db)])
    await db.commit()
    return await summarize(db, conversation, user)


async def get_messages(
    db: AsyncSession,
    conversation_id: uuid.UUID,
    user: User,
    before: int | None = None,
    limit: int = 50,
    admin_reason: str | None = None,
) -> MessagePage:
    """Participants read freely. An admin who is not a participant must give a reason, and the
    read is logged in admin_chat_access_log and the audit log (ADR 0003)."""
    conversation = await _conversation(db, conversation_id)
    if not await _is_participant(db, conversation.id, user.id):
        if user.role != "super_admin":
            raise HTTPException(
                status.HTTP_403_FORBIDDEN, "You are not part of this conversation."
            )
        await log_admin_access(db, user, conversation, admin_reason)
    limit = max(1, min(limit, 100))
    rows = await chat_provider.list_messages(db, conversation.id, before, limit)
    names = {p.user_id: p.name for p in await _participants(db, conversation.id)}
    missing = {m.sender_id for m in rows if m.sender_id and m.sender_id not in names}
    for sender_id in missing:
        sender = await db.get(User, sender_id)
        if sender:
            names[sender_id] = sender.name
    items = [_message_out(m, names.get(m.sender_id) if m.sender_id else None) for m in rows]
    await db.commit()
    return MessagePage(items=items, next_before=rows[0].id if len(rows) == limit else None)


async def log_admin_access(
    db: AsyncSession,
    admin: User,
    conversation: Conversation,
    reason: str | None,
    report_id: uuid.UUID | None = None,
) -> None:
    if not reason or len(reason.strip()) < 3:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Give a reason (at least 3 characters) to open this conversation. The access is logged.",
        )
    db.add(
        AdminChatAccessLog(
            admin_id=admin.id,
            conversation_id=conversation.id,
            reason=reason.strip()[:1000],
            report_id=report_id,
            created_at=datetime.now(UTC),
        )
    )
    await record_audit_log(
        db=db,
        action="admin.chat.read",
        actor_id=admin.id,
        actor_role=admin.role,
        target_type="conversation",
        target_id=str(conversation.id),
        meta={"reason": reason.strip()[:200], "type": conversation.type},
    )


async def send_message(
    db: AsyncSession, conversation_id: uuid.UUID, user: User, body: str
) -> MessageOut:
    conversation = await _conversation(db, conversation_id)
    await _require_participant(db, conversation, user)
    now = datetime.now(UTC)
    can_reply, notice = await _can_reply(db, conversation, user, now)
    if not can_reply:
        raise HTTPException(status.HTTP_403_FORBIDDEN, notice or "You cannot reply here.")

    sent_last_minute = (
        await db.execute(
            select(func.count(Message.id)).where(
                Message.sender_id == user.id, Message.created_at >= now - timedelta(minutes=1)
            )
        )
    ).scalar() or 0
    if int(sent_last_minute) >= MAX_PER_MINUTE:
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "You are sending messages too fast. Wait a minute and try again.",
        )

    text = body.strip()
    if not text:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "The message is empty.")
    booking = await _booking_for(db, conversation)
    if booking is not None and not await _booking_paid(db, booking):
        text = mask_contacts(text)

    message = await chat_provider.send(db, conversation, user, text, "text")
    if conversation.type == "support" and conversation.status == "resolved":
        conversation.status = "open"
    await _notify_new_message(db, conversation, user, now)
    await db.commit()
    return _message_out(message, user.name)


async def mark_read(db: AsyncSession, conversation_id: uuid.UUID, user: User) -> None:
    conversation = await _conversation(db, conversation_id)
    await _require_participant(db, conversation, user)
    await chat_provider.mark_read(db, conversation.id, user.id)
    await db.commit()


async def stream_conversation(
    db: AsyncSession, conversation_id: uuid.UUID, user: User
) -> AsyncIterator[str]:
    """SSE frames for one conversation. Access is checked once, before streaming starts."""
    conversation = await _conversation(db, conversation_id)
    await _require_participant(db, conversation, user)

    async def frames() -> AsyncIterator[str]:
        yield "retry: 3000\n\n"
        async for payload in chat_provider.stream(conversation.id):
            yield f"data: {payload}\n\n" if payload else ": keep-alive\n\n"

    return frames()


async def block_user(db: AsyncSession, user: User, blocked_id: uuid.UUID) -> None:
    if blocked_id == user.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "You cannot block yourself.")
    target = await db.get(User, blocked_id)
    if target is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found.")
    if target.role == "super_admin":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Hunar support cannot be blocked.")
    if await db.get(Block, (user.id, blocked_id)) is None:
        db.add(Block(blocker_id=user.id, blocked_id=blocked_id, created_at=datetime.now(UTC)))
    await record_audit_log(
        db=db,
        action="chat.user_blocked",
        actor_id=user.id,
        actor_role=user.role,
        target_type="user",
        target_id=str(blocked_id),
    )
    await db.commit()


async def unblock_user(db: AsyncSession, user: User, blocked_id: uuid.UUID) -> None:
    block = await db.get(Block, (user.id, blocked_id))
    if block is not None:
        await db.delete(block)
        await record_audit_log(
            db=db,
            action="chat.user_unblocked",
            actor_id=user.id,
            actor_role=user.role,
            target_type="user",
            target_id=str(blocked_id),
        )
    await db.commit()


async def list_blocks(db: AsyncSession, user: User) -> list[tuple[uuid.UUID, str]]:
    rows = await db.execute(
        select(User.id, User.name)
        .join(Block, Block.blocked_id == User.id)
        .where(Block.blocker_id == user.id)
    )
    return [(r.id, r.name) for r in rows]


async def report_conversation(
    db: AsyncSession,
    user: User,
    conversation_id: uuid.UUID,
    message_id: int | None,
    reason: str,
) -> Report:
    conversation = await _conversation(db, conversation_id)
    await _require_participant(db, conversation, user)
    if message_id is not None:
        message = await db.get(Message, message_id)
        if message is None or message.conversation_id != conversation.id:
            raise HTTPException(
                status.HTTP_404_NOT_FOUND, "Message not found in this conversation."
            )
    report = Report(
        id=uuid.uuid4(),
        reporter_id=user.id,
        conversation_id=conversation.id,
        message_id=message_id,
        reason=reason.strip(),
        status="open",
        created_at=datetime.now(UTC),
    )
    db.add(report)
    await db.flush()
    await record_audit_log(
        db=db,
        action="chat.reported",
        actor_id=user.id,
        actor_role=user.role,
        target_type="report",
        target_id=str(report.id),
        meta={"conversation_id": str(conversation.id), "message_id": message_id},
    )
    for admin_id in await _active_admin_ids(db):
        await notify(
            db,
            admin_id,
            "report",
            "New chat report",
            f"{user.name} reported a conversation: {reason.strip()[:120]}",
            link="/admin/reports",
        )
    await db.commit()
    return report


def sse_payload(data: dict[str, object]) -> str:
    return f"data: {json.dumps(data, default=str)}\n\n"
