"""notify() service and booking/gate notifications (v3 P0.12)."""

import uuid
from unittest.mock import AsyncMock, MagicMock

import pytest

from app.models.booking import Booking
from app.models.mentor import MentorProfile, MentorService
from app.models.notification import Notification
from app.services.booking import _notify_status_change
from app.services.notification import notify


def _db() -> tuple[AsyncMock, list[Notification]]:
    added: list[Notification] = []
    db = AsyncMock()
    db.add = MagicMock(side_effect=added.append)
    return db, added


def _booking(status: str) -> tuple[Booking, uuid.UUID, uuid.UUID]:
    mentee_id, mentor_user_id = uuid.uuid4(), uuid.uuid4()
    booking = Booking(id=uuid.uuid4(), entrepreneur_id=mentee_id, status=status)
    booking.mentor = MentorProfile(id=uuid.uuid4(), user_id=mentor_user_id)
    booking.service = MentorService(id=uuid.uuid4(), title="Pricing review")
    return booking, mentee_id, mentor_user_id


@pytest.mark.asyncio
async def test_notify_joins_the_callers_transaction() -> None:
    db, added = _db()
    user_id = uuid.uuid4()

    await notify(db, user_id, "gate", "Your launch plan is ready", "12 tasks", link="/plan")

    assert [(n.user_id, n.type, n.link, n.is_read) for n in added] == [
        (user_id, "gate", "/plan", False)
    ]
    db.commit.assert_not_called()


@pytest.mark.asyncio
async def test_accept_notifies_the_mentee_not_the_mentor_who_acted() -> None:
    db, added = _db()
    booking, mentee_id, mentor_user_id = _booking("accepted")

    await _notify_status_change(db, booking, actor_id=mentor_user_id)

    assert [n.user_id for n in added] == [mentee_id]
    assert added[0].title == "Session accepted"
    assert "Pricing review" in added[0].message


@pytest.mark.asyncio
async def test_cancel_by_mentee_notifies_the_mentor() -> None:
    db, added = _db()
    booking, mentee_id, mentor_user_id = _booking("cancelled")

    await _notify_status_change(db, booking, actor_id=mentee_id)

    assert [(n.user_id, n.link) for n in added] == [(mentor_user_id, "/mentor")]


@pytest.mark.asyncio
async def test_admin_action_notifies_both_participants() -> None:
    db, added = _db()
    booking, mentee_id, mentor_user_id = _booking("completed")

    await _notify_status_change(db, booking, actor_id=uuid.uuid4())

    assert {n.user_id for n in added} == {mentee_id, mentor_user_id}
