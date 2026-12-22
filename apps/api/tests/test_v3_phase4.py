"""Acceptance tests for Hunar v3 Phase 4 (Tasks 89-94: Agora Rooms, Presence, Overlap, Usage, Reminders, Summary)."""

import uuid
from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, MagicMock

import pytest
from httpx import ASGITransport, AsyncClient

from app.auth.dependencies import get_current_user
from app.auth.jwt import create_access_token
from app.auth.password import hash_password
from app.core.database import get_db
from app.main import app
from app.models.booking import Booking, SessionPresence
from app.models.business import Business
from app.models.mentor import MentorProfile, MentorService
from app.models.plan import LaunchPlan
from app.models.user import User
from app.services.booking import (
    compute_verified_overlap_minutes,
    process_session_reminders,
)
from app.services.session_summary import extract_action_items_rule_based


# ---------------------------------------------------------------------------
# Fixtures & Auth Helper
# ---------------------------------------------------------------------------
def auth_headers(user: User) -> dict[str, str]:
    token = create_access_token(user_id=user.id, role=user.role, email=user.email)
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def admin_user() -> User:
    return User(
        id=uuid.uuid4(),
        email="admin@hunar.pk",
        name="Super Admin",
        role="super_admin",
        password_hash=hash_password("AdminPass123!"),
        status="active",
        language="en",
        force_password_change=False,
    )


@pytest.fixture
def mentor_user() -> User:
    return User(
        id=uuid.uuid4(),
        email="mentor@hunar.pk",
        name="Dr. Fatima Mentor",
        role="mentor",
        password_hash=hash_password("MentorPass123!"),
        status="active",
        language="en",
        force_password_change=False,
    )


@pytest.fixture
def mentee_user() -> User:
    return User(
        id=uuid.uuid4(),
        email="mentee@hunar.pk",
        name="Zainab Entrepreneur",
        role="entrepreneur",
        password_hash=hash_password("MenteePass123!"),
        status="active",
        language="en",
        force_password_change=False,
    )


@pytest.fixture
def third_party_user() -> User:
    return User(
        id=uuid.uuid4(),
        email="outsider@hunar.pk",
        name="Intruder User",
        role="entrepreneur",
        password_hash=hash_password("OutsiderPass123!"),
        status="active",
        language="en",
        force_password_change=False,
    )


@pytest.fixture
def mentor_profile(mentor_user: User) -> MentorProfile:
    return MentorProfile(
        id=uuid.uuid4(),
        user_id=mentor_user.id,
        user=mentor_user,
        bio="Experienced artisan mentor",
        niches=["textiles", "pricing"],
        languages=["Urdu", "English"],
        rating=4.9,
        review_count=12,
        status="active",
    )


@pytest.fixture
def mentor_service(mentor_profile: MentorProfile) -> MentorService:
    return MentorService(
        id=uuid.uuid4(),
        mentor_id=mentor_profile.id,
        mentor=mentor_profile,
        title="Product Strategy 1-on-1",
        description="Comprehensive review of your product catalogue",
        type="1-on-1",
        duration_min=30,
        price_pkr=1500,
        active=True,
    )


# ---------------------------------------------------------------------------
# Task 89: Server-side Agora RTC Token Generation Tests
# ---------------------------------------------------------------------------
@pytest.mark.asyncio
async def test_room_token_generation_within_window(
    mentee_user: User,
    mentor_user: User,
    mentor_profile: MentorProfile,
    mentor_service: MentorService,
) -> None:
    """Mentee and Mentor can both obtain short-lived RTC room tokens within join window (Task 89)."""
    now = datetime.now(UTC)
    scheduled_at = now + timedelta(minutes=5)  # Within 10m window before slot

    booking = Booking(
        id=uuid.uuid4(),
        service_id=mentor_service.id,
        service=mentor_service,
        mentor_id=mentor_profile.id,
        mentor=mentor_profile,
        entrepreneur_id=mentee_user.id,
        entrepreneur=mentee_user,
        status="accepted",
        scheduled_at=scheduled_at,
        meeting_url="https://meet.google.com/abc-defg-hij",
        phone_contact="03001234567",
        payment_mode="demo",
        created_at=now,
    )

    mock_db = AsyncMock()
    mock_db.execute.return_value = MagicMock(scalar_one_or_none=MagicMock(return_value=booking))

    app.dependency_overrides[get_db] = lambda: mock_db
    app.dependency_overrides[get_current_user] = lambda: mentee_user

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.post(
            f"/api/v1/bookings/{booking.id}/room/token",
            headers=auth_headers(mentee_user),
        )

        assert res.status_code == 200, res.text
        data = res.json()
        assert "token" in data
        assert data["channel_name"] == f"hunar-room-{booking.id}"
        assert data["uid"] > 0
        assert "expires_at" in data
        assert "join_window_start" in data

    # Mentor should also succeed
    app.dependency_overrides[get_current_user] = lambda: mentor_user
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.post(
            f"/api/v1/bookings/{booking.id}/room/token",
            headers=auth_headers(mentor_user),
        )
        assert res.status_code == 200
        assert res.json()["channel_name"] == f"hunar-room-{booking.id}"

    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_room_token_denied_for_third_party(
    mentee_user: User,
    mentor_profile: MentorProfile,
    mentor_service: MentorService,
    third_party_user: User,
) -> None:
    """A third party user cannot get a token for another user's booking (Acceptance gate)."""
    now = datetime.now(UTC)
    booking = Booking(
        id=uuid.uuid4(),
        service_id=mentor_service.id,
        service=mentor_service,
        mentor_id=mentor_profile.id,
        mentor=mentor_profile,
        entrepreneur_id=mentee_user.id,
        status="accepted",
        scheduled_at=now + timedelta(minutes=5),
        created_at=now,
    )

    mock_db = AsyncMock()
    mock_db.execute.return_value = MagicMock(scalar_one_or_none=MagicMock(return_value=booking))

    app.dependency_overrides[get_db] = lambda: mock_db
    app.dependency_overrides[get_current_user] = lambda: third_party_user

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.post(
            f"/api/v1/bookings/{booking.id}/room/token",
            headers=auth_headers(third_party_user),
        )
        assert res.status_code == 403

    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_room_token_outside_join_window(
    mentee_user: User,
    mentor_profile: MentorProfile,
    mentor_service: MentorService,
) -> None:
    """Tokens fail outside the join window (too early or too late) (Acceptance gate)."""
    now = datetime.now(UTC)

    # Too early: session is in 2 hours (join window only opens 10m before)
    early_booking = Booking(
        id=uuid.uuid4(),
        service_id=mentor_service.id,
        service=mentor_service,
        mentor_id=mentor_profile.id,
        mentor=mentor_profile,
        entrepreneur_id=mentee_user.id,
        status="accepted",
        scheduled_at=now + timedelta(hours=2),
        created_at=now,
    )

    mock_db = AsyncMock()
    mock_db.execute.return_value = MagicMock(
        scalar_one_or_none=MagicMock(return_value=early_booking)
    )

    app.dependency_overrides[get_db] = lambda: mock_db
    app.dependency_overrides[get_current_user] = lambda: mentee_user

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.post(
            f"/api/v1/bookings/{early_booking.id}/room/token",
            headers=auth_headers(mentee_user),
        )
        assert res.status_code == 400
        assert "Join window has not opened yet" in res.json()["detail"]

    # Too late: session ended 2 hours ago
    late_booking = Booking(
        id=uuid.uuid4(),
        service_id=mentor_service.id,
        service=mentor_service,
        mentor_id=mentor_profile.id,
        mentor=mentor_profile,
        entrepreneur_id=mentee_user.id,
        status="accepted",
        scheduled_at=now - timedelta(hours=2),
        created_at=now,
    )
    mock_db.execute.return_value = MagicMock(
        scalar_one_or_none=MagicMock(return_value=late_booking)
    )

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.post(
            f"/api/v1/bookings/{late_booking.id}/room/token",
            headers=auth_headers(mentee_user),
        )
        assert res.status_code == 400
        assert "Join window has expired" in res.json()["detail"]

    app.dependency_overrides.clear()


# ---------------------------------------------------------------------------
# Task 91: Session Presence & Overlap Calculation Tests
# ---------------------------------------------------------------------------
def test_compute_verified_overlap_minutes_accuracy() -> None:
    """Overlapping presence calculates exact verified call minutes."""
    base_time = datetime(2026, 11, 2, 10, 0, 0, tzinfo=UTC)

    booking_id = uuid.uuid4()
    mentee_id = uuid.uuid4()
    mentor_id = uuid.uuid4()

    # Mentee present: 10:00 to 10:25 (25 min)
    mentee_presences = [
        SessionPresence(
            id=uuid.uuid4(),
            booking_id=booking_id,
            user_id=mentee_id,
            joined_at=base_time,
            left_at=base_time + timedelta(minutes=25),
        )
    ]

    # Mentor present: 10:05 to 10:30 (25 min)
    mentor_presences = [
        SessionPresence(
            id=uuid.uuid4(),
            booking_id=booking_id,
            user_id=mentor_id,
            joined_at=base_time + timedelta(minutes=5),
            left_at=base_time + timedelta(minutes=30),
        )
    ]

    # Simultaneous overlap: 10:05 to 10:25 = exactly 20 minutes
    overlap = compute_verified_overlap_minutes(
        mentee_presences, mentor_presences, now=base_time + timedelta(minutes=30)
    )
    assert overlap == 20


@pytest.mark.asyncio
async def test_presence_logging_and_delivered_flag(
    mentee_user: User,
    mentor_user: User,
    mentor_profile: MentorProfile,
    mentor_service: MentorService,
) -> None:
    """Session counts as delivered when overlap >= 50% of duration (Task 91)."""
    now = datetime.now(UTC)
    booking = Booking(
        id=uuid.uuid4(),
        service_id=mentor_service.id,
        service=mentor_service,  # 30 min duration -> 50% = 15 min
        mentor_id=mentor_profile.id,
        mentor=mentor_profile,
        entrepreneur_id=mentee_user.id,
        status="accepted",
        scheduled_at=now,
        verified_minutes=0,
        delivered=False,
        created_at=now,
    )

    # Seed 18 minutes of overlap
    mentee_p = SessionPresence(
        id=uuid.uuid4(),
        booking_id=booking.id,
        user_id=mentee_user.id,
        joined_at=now - timedelta(minutes=20),
        left_at=None,  # currently open, will be closed by leave action
    )
    mentor_p = SessionPresence(
        id=uuid.uuid4(),
        booking_id=booking.id,
        user_id=mentor_user.id,
        joined_at=now - timedelta(minutes=18),
        left_at=now,
    )

    booking_mock = MagicMock(scalar_one_or_none=MagicMock(return_value=booking))
    active_mock = MagicMock(scalar_one_or_none=MagicMock(return_value=mentee_p))
    presences_mock = MagicMock(
        scalars=MagicMock(return_value=MagicMock(all=MagicMock(return_value=[mentee_p, mentor_p])))
    )

    mock_db = AsyncMock()
    mock_db.execute.side_effect = [booking_mock, active_mock, presences_mock]

    app.dependency_overrides[get_db] = lambda: mock_db
    app.dependency_overrides[get_current_user] = lambda: mentee_user

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.post(
            f"/api/v1/bookings/{booking.id}/room/presence",
            headers=auth_headers(mentee_user),
            json={"action": "leave", "source": "client"},
        )
        assert res.status_code == 200
        data = res.json()
        assert data["verified_minutes"] == 18
        assert data["delivered"] is True  # 18 >= 15 min

    app.dependency_overrides.clear()


# ---------------------------------------------------------------------------
# Task 92: Admin Agora RTC Minutes Usage Card & Guard
# ---------------------------------------------------------------------------
@pytest.mark.asyncio
async def test_admin_agora_rtc_usage_stats(admin_user: User) -> None:
    """Super Admin can retrieve monthly Agora RTC minutes and 70% threshold guard (Task 92)."""
    mock_db = AsyncMock()
    mock_db.execute.return_value = MagicMock(scalar=MagicMock(return_value=1250))

    app.dependency_overrides[get_db] = lambda: mock_db
    app.dependency_overrides[get_current_user] = lambda: admin_user

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.get(
            "/api/v1/admin/agora/usage",
            headers=auth_headers(admin_user),
        )
        assert res.status_code == 200
        data = res.json()
        assert data["total_minutes_used"] == 1250
        assert data["free_allowance_minutes"] == 10000
        assert data["percentage_used"] == 12.5
        assert data["warning_threshold_percent"] == 70.0
        assert data["is_warning"] is False

    app.dependency_overrides.clear()


# ---------------------------------------------------------------------------
# Task 93: Automated Reminders Dispatch (24h & 15m)
# ---------------------------------------------------------------------------
@pytest.mark.asyncio
async def test_process_session_reminders(
    mentee_user: User,
    mentor_user: User,
    mentor_profile: MentorProfile,
    mentor_service: MentorService,
) -> None:
    """Reminders are dispatched 24h and 15m before session start (Task 93)."""
    now = datetime.now(UTC)

    b_24h = Booking(
        id=uuid.uuid4(),
        service=mentor_service,
        mentor=mentor_profile,
        entrepreneur_id=mentee_user.id,
        entrepreneur=mentee_user,
        status="accepted",
        scheduled_at=now + timedelta(hours=12),  # In 24h window
        reminder_24h_sent=False,
        reminder_15m_sent=False,
    )

    b_15m = Booking(
        id=uuid.uuid4(),
        service=mentor_service,
        mentor=mentor_profile,
        entrepreneur_id=mentee_user.id,
        entrepreneur=mentee_user,
        status="scheduled",
        scheduled_at=now + timedelta(minutes=10),  # In 15m window
        reminder_24h_sent=True,
        reminder_15m_sent=False,
    )

    mock_db = AsyncMock()
    mock_db.execute.return_value = MagicMock(
        scalars=MagicMock(return_value=MagicMock(all=MagicMock(return_value=[b_24h, b_15m])))
    )

    res = await process_session_reminders(mock_db)
    assert res["reminders_24h_sent"] >= 1
    assert res["reminders_15m_sent"] >= 1
    assert b_24h.reminder_24h_sent is True
    assert b_15m.reminder_15m_sent is True


# ---------------------------------------------------------------------------
# Task 94: Session Summary Agent & Add to Launch Plan
# ---------------------------------------------------------------------------
def test_extract_action_items_rule_based() -> None:
    """Rule-based parser accurately extracts 3 to 5 actionable tasks from session notes."""
    notes = (
        "Great session with Zainab today. Here is what we decided:\n"
        "- Action: Post 3 sample kurtas on WhatsApp status with price tags\n"
        "- Follow up with Lahore boutique owner regarding wholesale samples\n"
        "- Recommendation: Calculate production cost per piece including packaging\n"
    )
    items = extract_action_items_rule_based(notes)
    assert len(items) >= 3
    assert len(items) <= 5
    assert all("id" in item and "title" in item for item in items)


@pytest.mark.asyncio
async def test_session_summary_and_add_to_launch_plan(
    mentee_user: User,
    mentor_user: User,
    mentor_profile: MentorProfile,
    mentor_service: MentorService,
) -> None:
    """Session summary generates tasks and entrepreneur adds them to launch plan (Task 94)."""
    now = datetime.now(UTC)
    booking = Booking(
        id=uuid.uuid4(),
        service_id=mentor_service.id,
        service=mentor_service,
        mentor_id=mentor_profile.id,
        mentor=mentor_profile,
        entrepreneur_id=mentee_user.id,
        status="completed",
        session_notes=(
            "Key takeaways for Amina:\n"
            "1. Take clear photos of embroidery work in morning daylight\n"
            "2. Offer 10% introductory discount for first 5 WhatsApp orders\n"
            "3. Collect customer phone numbers in dedicated notebook\n"
        ),
        action_items=None,
        created_at=now,
    )

    biz = Business(
        id=uuid.uuid4(),
        owner_id=mentee_user.id,
        name="Amina Crafts",
        niche="apparel",
        city="Lahore",
        budget_pkr=10000,
        hours_per_week=20,
        languages=["Urdu"],
        platforms=["whatsapp"],
    )
    plan = LaunchPlan(
        id=uuid.uuid4(),
        business_id=biz.id,
        status="approved",
    )

    mock_db = AsyncMock()

    # Route 1: POST /api/v1/bookings/{id}/summary
    mock_db.execute.return_value = MagicMock(scalar_one_or_none=MagicMock(return_value=booking))

    app.dependency_overrides[get_db] = lambda: mock_db
    app.dependency_overrides[get_current_user] = lambda: mentee_user

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.post(
            f"/api/v1/bookings/{booking.id}/summary",
            headers=auth_headers(mentee_user),
        )
        assert res.status_code == 200, res.text
        data = res.json()
        assert len(data["action_items"]) >= 3
        assert "generated_by" in data

    # Route 2: POST /api/v1/bookings/{id}/action-items/add-to-plan
    # Set action items on booking
    booking.action_items = data["action_items"]

    # Mock DB query sequence: booking, biz, plan
    mock_db.execute.side_effect = [
        MagicMock(scalar_one_or_none=MagicMock(return_value=booking)),
        MagicMock(scalars=MagicMock(return_value=MagicMock(first=MagicMock(return_value=biz)))),
        MagicMock(scalars=MagicMock(return_value=MagicMock(first=MagicMock(return_value=plan)))),
    ]

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.post(
            f"/api/v1/bookings/{booking.id}/action-items/add-to-plan",
            headers=auth_headers(mentee_user),
        )
        assert res.status_code == 200
        plan_res = res.json()
        assert plan_res["added_count"] >= 3
        assert plan_res["plan_id"] == str(plan.id)

    app.dependency_overrides.clear()


def test_agora_access_token2_structure_and_signature() -> None:
    """The token is a real AccessToken2: decodable, carrying our channel/uid, correctly signed.

    The old code produced a home-made "007" string that Agora's servers would reject.
    """
    import base64
    import hashlib
    import hmac
    import struct
    import zlib

    from app.services.agora import build_access_token2

    cert = "5CFd2fd1755d40ecb72977518be15d3b"
    token = build_access_token2(
        "970CA35de60c44645bbae8a215061b33",
        cert,
        "hunar-room-abc",
        2882341273,
        600,
        issue_ts=1111111,
        salt=1,
    )
    assert token.startswith("007")
    raw = zlib.decompress(base64.b64decode(token[3:]))

    pos = 0

    def u16() -> int:
        nonlocal pos
        (v,) = struct.unpack_from("<H", raw, pos)
        pos += 2
        return int(v)

    def u32() -> int:
        nonlocal pos
        (v,) = struct.unpack_from("<I", raw, pos)
        pos += 4
        return int(v)

    def string() -> bytes:
        nonlocal pos
        n = u16()
        out = raw[pos : pos + n]
        pos += n
        return out

    signature = string()
    signing_info = raw[pos:]
    assert string() == b"970CA35de60c44645bbae8a215061b33"
    assert (u32(), u32(), u32()) == (1111111, 600, 1)
    assert u16() == 1  # one service
    assert u16() == 1  # RTC
    privileges = {u16(): u32() for _ in range(u16())}
    assert privileges == {1: 600, 2: 600, 3: 600, 4: 600}
    assert string() == b"hunar-room-abc"
    assert string() == b"2882341273"
    assert pos == len(raw)

    key = hmac.new(struct.pack("<I", 1111111), cert.encode(), hashlib.sha256).digest()
    key = hmac.new(struct.pack("<I", 1), key, hashlib.sha256).digest()
    assert signature == hmac.new(key, signing_info, hashlib.sha256).digest()
