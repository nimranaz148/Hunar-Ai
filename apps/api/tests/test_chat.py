"""Messaging rules (v3 P2 acceptance): who may chat, masking, rate limit, blocks, reports,
audited admin review, broadcasts."""

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException

from app.models.booking import Booking
from app.models.chat import (
    AdminChatAccessLog,
    Conversation,
    ConversationParticipant,
    Message,
    Report,
)
from app.models.mentor import MentorProfile
from app.models.user import User
from app.schemas.chat import BroadcastRequest
from app.services import chat, chat_admin


def _user(role: str = "entrepreneur", name: str = "Sara") -> User:
    return User(
        id=uuid.uuid4(),
        email=f"{uuid.uuid4().hex[:6]}@hunar.pk",
        name=name,
        role=role,
        status="active",
    )


def _db(objects: dict[tuple[type, Any], Any] | None = None) -> tuple[AsyncMock, list[Any]]:
    """db.get answers from `objects`; db.add records what was added."""
    store = dict(objects or {})
    added: list[Any] = []
    db = AsyncMock()

    async def get(model: type, key: Any) -> Any:
        return store.get((model, key))

    def add(item: Any) -> None:
        if isinstance(item, Message) and getattr(item, "id", None) is None:
            item.id = len(added) + 1
        added.append(item)

    db.get = AsyncMock(side_effect=get)
    db.add = MagicMock(side_effect=add)
    return db, added


def _booking(status: str, mentee: User, mentor_user: User) -> tuple[Booking, MentorProfile]:
    profile = MentorProfile(id=uuid.uuid4(), user_id=mentor_user.id)
    booking = Booking(
        id=uuid.uuid4(),
        entrepreneur_id=mentee.id,
        mentor_id=profile.id,
        service_id=uuid.uuid4(),
        status=status,
    )
    return booking, profile


# --------------------------------------------------------------------------- who may chat


@pytest.mark.asyncio
async def test_mentor_cannot_chat_before_the_booking_is_accepted() -> None:
    mentee, mentor = _user(), _user("mentor", "Ayesha")
    booking, profile = _booking("requested", mentee, mentor)
    db, _ = _db({(Booking, booking.id): booking, (MentorProfile, profile.id): profile})

    with pytest.raises(HTTPException) as exc:
        await chat.open_booking_conversation(db, booking.id, mentor)

    assert exc.value.status_code == 409


@pytest.mark.asyncio
async def test_a_mentor_outside_the_booking_cannot_open_its_chat() -> None:
    mentee, mentor, stranger = _user(), _user("mentor"), _user("mentor", "Other")
    booking, profile = _booking("accepted", mentee, mentor)
    db, _ = _db({(Booking, booking.id): booking, (MentorProfile, profile.id): profile})

    with pytest.raises(HTTPException) as exc:
        await chat.open_booking_conversation(db, booking.id, stranger)

    assert exc.value.status_code == 403


@pytest.mark.asyncio
async def test_a_non_participant_cannot_read_messages() -> None:
    conversation = Conversation(id=uuid.uuid4(), type="booking", status="open")
    outsider = _user()
    db, _ = _db({(Conversation, conversation.id): conversation})

    with pytest.raises(HTTPException) as exc:
        await chat.get_messages(db, conversation.id, outsider)

    assert exc.value.status_code == 403


# --------------------------------------------------------------------------- safety rules


def test_phone_numbers_and_links_are_masked() -> None:
    masked = chat.mask_contacts(
        "Call me on 0300-1234567 or +92 321 7654321, see wa.me/923001234567 or a@b.pk"
    )
    assert "0300" not in masked and "321" not in masked
    assert "wa.me" not in masked and "a@b.pk" not in masked
    assert masked.count("[number hidden]") == 2


async def _send_setup(
    *, paid: bool, sent_last_minute: int = 0, blocked: bool = False
) -> tuple[AsyncMock, User, Conversation, list[Any]]:
    sender, other = _user(), _user("mentor", "Ayesha")
    booking, _ = _booking("accepted", sender, other)
    conversation = Conversation(
        id=uuid.uuid4(), type="booking", status="open", booking_id=booking.id
    )
    db, added = _db(
        {
            (Conversation, conversation.id): conversation,
            (Booking, booking.id): booking,
            (ConversationParticipant, (conversation.id, sender.id)): ConversationParticipant(
                conversation_id=conversation.id, user_id=sender.id
            ),
        }
    )
    with_patch = {
        "_participant_ids": AsyncMock(return_value=[sender.id, other.id]),
        "_blocked_between": AsyncMock(return_value=blocked),
        "_booking_paid": AsyncMock(return_value=paid),
        "_notify_new_message": AsyncMock(),
    }
    for name, value in with_patch.items():
        setattr(chat, f"_test_{name}", value)
    count = MagicMock()
    count.scalar.return_value = sent_last_minute
    db.execute = AsyncMock(return_value=count)
    return db, sender, conversation, added


@pytest.mark.asyncio
async def test_contacts_are_hidden_before_payment_and_shown_after() -> None:
    for paid, expect_hidden in ((False, True), (True, False)):
        db, sender, conversation, added = await _send_setup(paid=paid)
        with (
            patch.object(chat, "_participant_ids", AsyncMock(return_value=[sender.id])),
            patch.object(chat, "_blocked_between", AsyncMock(return_value=False)),
            patch.object(chat, "_booking_paid", AsyncMock(return_value=paid)),
            patch.object(chat, "_notify_new_message", AsyncMock()),
        ):
            out = await chat.send_message(db, conversation.id, sender, "My number is 03001234567")
        assert ("[number hidden]" in out.body) is expect_hidden
        assert any(isinstance(m, Message) for m in added)


@pytest.mark.asyncio
async def test_twenty_first_message_in_a_minute_is_refused() -> None:
    db, sender, conversation, _ = await _send_setup(paid=True, sent_last_minute=20)
    with (
        patch.object(chat, "_participant_ids", AsyncMock(return_value=[sender.id])),
        patch.object(chat, "_blocked_between", AsyncMock(return_value=False)),
        patch.object(chat, "_booking_paid", AsyncMock(return_value=True)),
        pytest.raises(HTTPException) as exc,
    ):
        await chat.send_message(db, conversation.id, sender, "hello")
    assert exc.value.status_code == 429


@pytest.mark.asyncio
async def test_a_block_stops_messages_between_the_pair() -> None:
    db, sender, conversation, _ = await _send_setup(paid=True)
    with (
        patch.object(chat, "_participant_ids", AsyncMock(return_value=[sender.id, uuid.uuid4()])),
        patch.object(chat, "_blocked_between", AsyncMock(return_value=True)),
        patch.object(chat, "_booking_paid", AsyncMock(return_value=True)),
        pytest.raises(HTTPException) as exc,
    ):
        await chat.send_message(db, conversation.id, sender, "hello")
    assert exc.value.status_code == 403
    assert "blocked" in exc.value.detail


def test_session_chat_turns_read_only_fourteen_days_after_the_session() -> None:
    now = datetime.now(UTC)
    done = Booking(status="completed", scheduled_at=now - timedelta(days=15))
    recent = Booking(status="completed", scheduled_at=now - timedelta(days=3))
    assert chat._booking_read_only(done, now) is True
    assert chat._booking_read_only(recent, now) is False
    assert chat._booking_read_only(Booking(status="cancelled"), now) is True


# --------------------------------------------------------------------------- reports & admin


@pytest.mark.asyncio
async def test_a_report_reaches_the_admin_queue() -> None:
    reporter, admin = _user(), _user("super_admin", "Admin")
    conversation = Conversation(id=uuid.uuid4(), type="booking", status="open")
    db, added = _db({(Conversation, conversation.id): conversation})
    with (
        patch.object(chat, "_require_participant", AsyncMock()),
        patch.object(chat, "_active_admin_ids", AsyncMock(return_value=[admin.id])),
        patch.object(chat, "record_audit_log", new_callable=AsyncMock) as audit,
        patch.object(chat, "notify", new_callable=AsyncMock) as notify,
    ):
        report = await chat.report_conversation(
            db, reporter, conversation.id, None, "Rude messages"
        )

    assert isinstance(report, Report) and report.status == "open"
    assert report in added
    assert notify.call_args.args[1] == admin.id
    assert audit.call_args.kwargs["action"] == "chat.reported"


@pytest.mark.asyncio
async def test_admin_can_review_any_conversation_and_each_read_is_logged() -> None:
    admin = _user("super_admin", "Admin")
    conversation = Conversation(id=uuid.uuid4(), type="booking", status="open")
    db, added = _db({(Conversation, conversation.id): conversation})
    with (
        patch.object(chat, "_participants", AsyncMock(return_value=[])),
        patch.object(chat.chat_provider, "list_messages", AsyncMock(return_value=[])),
        patch.object(chat, "record_audit_log", new_callable=AsyncMock) as audit,
    ):
        page = await chat.get_messages(db, conversation.id, admin, admin_reason="Quality check")

    logs = [obj for obj in added if isinstance(obj, AdminChatAccessLog)]
    assert page.items == []
    assert [(log.admin_id, log.reason) for log in logs] == [(admin.id, "Quality check")]
    assert audit.call_args.kwargs["action"] == "admin.chat.read"


@pytest.mark.asyncio
async def test_admin_review_without_a_reason_is_refused() -> None:
    admin = _user("super_admin", "Admin")
    conversation = Conversation(id=uuid.uuid4(), type="support", status="open")
    db, added = _db({(Conversation, conversation.id): conversation})

    with pytest.raises(HTTPException) as exc:
        await chat.get_messages(db, conversation.id, admin)

    assert exc.value.status_code == 400
    assert not added


@pytest.mark.asyncio
async def test_announcement_reaches_every_user_in_the_cohort() -> None:
    admin = _user("super_admin", "Admin")
    cohort = [uuid.uuid4() for _ in range(3)]
    db, added = _db()
    result = MagicMock()
    result.scalars.return_value = cohort
    db.execute = AsyncMock(return_value=result)
    with (
        patch.object(chat.chat_provider, "send", AsyncMock()),
        patch.object(chat_admin, "notify", new_callable=AsyncMock) as notify,
        patch.object(chat_admin, "record_audit_log", new_callable=AsyncMock),
    ):
        out = await chat_admin.broadcast(
            db,
            admin,
            BroadcastRequest(
                audience="cohort", program_id=uuid.uuid4(), title="Eid offer", body="Hi"
            ),
        )

    members = {p.user_id for p in added if isinstance(p, ConversationParticipant)}
    assert out.recipients == 3
    assert members == {admin.id, *cohort}
    assert {c.args[1] for c in notify.call_args_list} == set(cohort)
