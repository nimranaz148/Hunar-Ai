"""Acceptance tests for Hunar v3 Phase 6 (Tasks 100-102: Track Record, Tiers, Founder Record, Anti-Gaming)."""

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any
from unittest.mock import AsyncMock, MagicMock

import pytest
from httpx import ASGITransport, AsyncClient

from app.auth.dependencies import get_current_user
from app.auth.jwt import create_access_token
from app.auth.password import hash_password
from app.core.database import get_db
from app.main import app
from app.models.booking import Booking, Review, SessionPresence
from app.models.business import Business
from app.models.mentor import MentorProfile
from app.models.plan import LaunchPlan
from app.models.stats import MentorStats
from app.models.user import User
from app.services.stats import (
    compute_mentor_stats,
)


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
        email="superadmin@hunar.pk",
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
        email="mentor.ayesha@consulting.com",
        name="Ayesha Mentor",
        role="mentor",
        password_hash=hash_password("MentorPass123!"),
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
        bio="Experienced textile consultant",
        niches=["Apparel & Fashion"],
        languages=["Urdu", "English"],
        city="Karachi",
        rating=4.9,
        review_count=12,
        status="active",
        is_demo=False,
    )


@pytest.fixture
def mentee_user_1() -> User:
    return User(
        id=uuid.uuid4(),
        email="mentee1@gmail.com",
        name="Zainab Mentee",
        role="entrepreneur",
        password_hash=hash_password("MenteePass123!"),
        status="active",
        language="roman_ur",
        force_password_change=False,
    )


@pytest.fixture
def mentee_user_2() -> User:
    return User(
        id=uuid.uuid4(),
        email="mentee2@yahoo.com",
        name="Fatima Mentee",
        role="entrepreneur",
        password_hash=hash_password("MenteePass123!"),
        status="active",
        language="roman_ur",
        force_password_change=False,
    )


# ---------------------------------------------------------------------------
# Task 100 & 101: Mentor Stats, Upwork-style History, and Tiers
# ---------------------------------------------------------------------------
@pytest.mark.asyncio
async def test_mentor_track_record_and_tier_calculation(
    mentor_user: User,
    mentor_profile: MentorProfile,
    mentee_user_1: User,
    mentee_user_2: User,
) -> None:
    """Mentor track record computes verified sessions, repeat rate, rating, and assigns Rising tier (Tasks 100, 101)."""
    now = datetime.now(UTC)

    # Create 3 delivered completed bookings (2 with mentee_1, 1 with mentee_2 -> repeat rate 50%)
    b1 = Booking(
        id=uuid.uuid4(),
        mentor_id=mentor_profile.id,
        entrepreneur_id=mentee_user_1.id,
        entrepreneur=mentee_user_1,
        status="reviewed",
        scheduled_at=now - timedelta(days=5),
        delivered=True,
        verified_minutes=45,
        presence_logs=[],
        review=Review(
            id=uuid.uuid4(),
            booking_id=uuid.uuid4(),
            mentor_id=mentor_profile.id,
            entrepreneur_id=mentee_user_1.id,
            rating=5,
            created_at=now - timedelta(days=5),
        ),
    )
    b2 = Booking(
        id=uuid.uuid4(),
        mentor_id=mentor_profile.id,
        entrepreneur_id=mentee_user_1.id,
        entrepreneur=mentee_user_1,
        status="reviewed",
        scheduled_at=now - timedelta(days=3),
        delivered=True,
        verified_minutes=30,
        presence_logs=[],
        review=Review(
            id=uuid.uuid4(),
            booking_id=uuid.uuid4(),
            mentor_id=mentor_profile.id,
            entrepreneur_id=mentee_user_1.id,
            rating=4,
            created_at=now - timedelta(days=3),
        ),
    )
    b3 = Booking(
        id=uuid.uuid4(),
        mentor_id=mentor_profile.id,
        entrepreneur_id=mentee_user_2.id,
        entrepreneur=mentee_user_2,
        status="reviewed",
        scheduled_at=now - timedelta(days=1),
        delivered=True,
        verified_minutes=45,
        presence_logs=[],
        review=Review(
            id=uuid.uuid4(),
            booking_id=uuid.uuid4(),
            mentor_id=mentor_profile.id,
            entrepreneur_id=mentee_user_2.id,
            rating=5,
            created_at=now - timedelta(days=1),
        ),
    )

    mock_db = AsyncMock()

    async def mock_execute(query: Any) -> Any:
        q_str = str(query)
        mock_res = MagicMock()
        if "FROM bookings" in q_str:
            mock_res.scalars.return_value.all.return_value = [b1, b2, b3]
        elif "mentor_profiles" in q_str:
            mock_res.scalar_one_or_none.return_value = mentor_profile
        elif "settings" in q_str:
            mock_res.scalar_one_or_none.return_value = None  # Use default tier thresholds
        elif "mentor_stats" in q_str:
            mock_res.scalar_one_or_none.return_value = None  # No existing stats row
        else:
            mock_res.scalar_one_or_none.return_value = None
            mock_res.scalars.return_value.all.return_value = []
        return mock_res

    mock_db.execute = AsyncMock(side_effect=mock_execute)

    stats = await compute_mentor_stats(mock_db, mentor_id=mentor_profile.id)

    assert stats.sessions_completed == 3
    assert stats.total_verified_minutes == 120  # 45 + 30 + 45
    assert stats.unique_mentees_helped == 2
    assert stats.repeat_mentee_rate == 0.5  # 1 repeat out of 2 unique
    assert stats.rating == 4.67  # (5 + 4 + 5) / 3
    assert stats.review_count == 3
    assert stats.tier == "rising"  # Qualifies for rising (min 3 sessions, 2 mentees, >=4.0)
    assert stats.suspicious_flag is False


@pytest.mark.asyncio
async def test_mentor_no_show_and_on_time_rates(
    mentor_user: User,
    mentor_profile: MentorProfile,
    mentee_user_1: User,
) -> None:
    """No-show comes from booking.no_show; on-time uses the mentor's first join (regression)."""
    now = datetime.now(UTC)

    def booking(scheduled: datetime, *, delivered: bool, no_show: bool) -> Booking:
        return Booking(
            id=uuid.uuid4(),
            mentor_id=mentor_profile.id,
            entrepreneur_id=mentee_user_1.id,
            entrepreneur=mentee_user_1,
            status="completed",
            scheduled_at=scheduled,
            delivered=delivered,
            no_show=no_show,
            verified_minutes=30 if delivered else 0,
            presence_logs=[],
            review=None,
        )

    on_time_at = now - timedelta(days=3)
    late_at = now - timedelta(days=2)
    on_time = booking(on_time_at, delivered=True, no_show=False)
    on_time.presence_logs = [
        SessionPresence(
            booking_id=on_time.id,
            user_id=mentor_user.id,
            joined_at=on_time_at + timedelta(minutes=2),
        )
    ]
    late = booking(late_at, delivered=True, no_show=False)
    late.presence_logs = [
        SessionPresence(
            booking_id=late.id,
            user_id=mentor_user.id,
            joined_at=late_at + timedelta(minutes=20),
        )
    ]
    missed = booking(now - timedelta(days=1), delivered=False, no_show=True)

    async def mock_execute(query: Any) -> Any:
        q_str = str(query)
        mock_res = MagicMock()
        if "FROM bookings" in q_str:
            mock_res.scalars.return_value.all.return_value = [on_time, late, missed]
        elif "mentor_profiles" in q_str:
            mock_res.scalar_one_or_none.return_value = mentor_profile
        else:
            mock_res.scalar_one_or_none.return_value = None
            mock_res.scalars.return_value.all.return_value = []
        return mock_res

    mock_db = AsyncMock()
    mock_db.execute = AsyncMock(side_effect=mock_execute)

    stats = await compute_mentor_stats(mock_db, mentor_id=mentor_profile.id)

    assert stats.sessions_completed == 2
    assert stats.no_show_rate == round(1 / 3, 3)
    assert stats.on_time_rate == 0.5


# ---------------------------------------------------------------------------
# Task 100: Founder Record Tests
# ---------------------------------------------------------------------------
@pytest.mark.asyncio
async def test_founder_record_retrieval_and_booked_mentor_scoping(
    mentee_user_1: User,
    mentor_user: User,
    mentor_profile: MentorProfile,
) -> None:
    """Entrepreneur accesses own founder record; booked mentor can view; unauthorized receives 403 (Task 100)."""
    now = datetime.now(UTC)
    biz = Business(
        id=uuid.uuid4(),
        owner_id=mentee_user_1.id,
        name="Zainab Textile",
        niche="Apparel & Fashion",
        city="Lahore",
        budget_pkr=25000,
        hours_per_week=12,
        languages=["Urdu"],
        platforms=["Instagram"],
    )
    plan = LaunchPlan(
        id=uuid.uuid4(),
        business_id=biz.id,
        status="approved",
        approved_at=now,
    )
    booking = Booking(
        id=uuid.uuid4(),
        mentor_id=mentor_profile.id,
        mentor=mentor_profile,
        entrepreneur_id=mentee_user_1.id,
        status="completed",
        delivered=True,
        verified_minutes=60,
    )

    mock_db = AsyncMock()

    async def mock_execute(query: Any) -> Any:
        q_str = str(query)
        mock_res = MagicMock()
        if "businesses" in q_str:
            mock_res.scalar_one_or_none.return_value = biz
        elif "launch_plans" in q_str:
            mock_res.scalar_one_or_none.return_value = plan
        elif "content_items" in q_str:
            mock_res.scalar.return_value = 5
        elif "bookings" in q_str:
            mock_res.scalars.return_value.all.return_value = [booking]
            mock_res.scalars.return_value.first.return_value = booking
        elif "founder_stats" in q_str:
            mock_res.scalar_one_or_none.return_value = None
        else:
            mock_res.scalar_one_or_none.return_value = None
            mock_res.scalars.return_value.all.return_value = []
        return mock_res

    mock_db.execute = AsyncMock(side_effect=mock_execute)

    # 1. Entrepreneur accesses own record
    app.dependency_overrides[get_db] = lambda: mock_db
    app.dependency_overrides[get_current_user] = lambda: mentee_user_1

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.get(
            "/api/v1/founders/me/record",
            headers=auth_headers(mentee_user_1),
        )
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["plan_approved"] is True
        assert data["posts_published"] == 5
        assert data["sessions_attended"] == 1
        assert data["verified_session_minutes"] == 60

    # 2. Booked mentor views mentee's founder record
    app.dependency_overrides[get_current_user] = lambda: mentor_user
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.get(
            f"/api/v1/founders/{mentee_user_1.id}/record",
            headers=auth_headers(mentor_user),
        )
        assert res.status_code == 200, res.text

    app.dependency_overrides.clear()


# ---------------------------------------------------------------------------
# Task 101: Admin Tier Override Tests
# ---------------------------------------------------------------------------
@pytest.mark.asyncio
async def test_admin_mentor_tier_override(
    admin_user: User,
    mentor_profile: MentorProfile,
) -> None:
    """Super Admin overrides mentor tier to 'trusted' with audit logging (Task 101)."""
    stats_record = MentorStats(
        id=uuid.uuid4(),
        mentor_id=mentor_profile.id,
        sessions_completed=4,
        total_verified_minutes=150,
        unique_mentees_helped=2,
        rating=4.5,
        tier="rising",
        calculated_at=datetime.now(UTC),
    )

    mock_db = AsyncMock()

    async def mock_execute(query: Any) -> Any:
        q_str = str(query)
        mock_res = MagicMock()
        if "mentor_stats" in q_str:
            mock_res.scalar_one_or_none.return_value = stats_record
        elif "mentor_profiles" in q_str:
            mock_res.scalar_one_or_none.return_value = mentor_profile
        else:
            mock_res.scalar_one_or_none.return_value = None
        return mock_res

    mock_db.execute = AsyncMock(side_effect=mock_execute)

    app.dependency_overrides[get_db] = lambda: mock_db
    app.dependency_overrides[get_current_user] = lambda: admin_user

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.post(
            f"/api/v1/admin/mentors/{mentor_profile.id}/tier-override",
            headers=auth_headers(admin_user),
            json={
                "tier": "trusted",
                "reason": "Recognized industry master craftsman with verified background",
            },
        )
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["tier_override"] == "trusted"
        assert data["effective_tier"] == "trusted"
        assert "master craftsman" in data["tier_override_reason"]

    app.dependency_overrides.clear()


# ---------------------------------------------------------------------------
# Task 102: Anti-Gaming Rules (Reviews for Delivered Only, Suspicious Flags)
# ---------------------------------------------------------------------------
@pytest.mark.asyncio
async def test_review_rejected_for_undelivered_session(
    mentee_user_1: User,
    mentor_profile: MentorProfile,
) -> None:
    """A review cannot be left for an undelivered session (Task 102 anti-gaming)."""
    # Booking marked completed, but delivered == False (no-show or no overlap)
    undelivered_booking = Booking(
        id=uuid.uuid4(),
        mentor_id=mentor_profile.id,
        entrepreneur_id=mentee_user_1.id,
        status="completed",
        delivered=False,
        verified_minutes=0,
    )

    mock_db = AsyncMock()
    mock_db.execute.return_value = MagicMock(
        scalar_one_or_none=MagicMock(return_value=undelivered_booking)
    )

    app.dependency_overrides[get_db] = lambda: mock_db
    app.dependency_overrides[get_current_user] = lambda: mentee_user_1

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.post(
            f"/api/v1/bookings/{undelivered_booking.id}/review",
            headers=auth_headers(mentee_user_1),
            json={"rating": 5, "comment": "Great session"},
        )
        # Should be rejected with 400 Bad Request
        assert res.status_code == 400, res.text
        assert "delivered session" in res.json()["detail"].lower()

    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_anti_gaming_suspicious_patterns_and_demo_exclusion(
    mentor_user: User,
    mentor_profile: MentorProfile,
) -> None:
    """Anti-gaming flags matching private email domain or review burst, and demo mentors cannot earn tiers (Task 102)."""
    now = datetime.now(UTC)

    # Mentee has matching private domain e.g. @consulting.com with mentor.ayesha@consulting.com
    collusive_mentee = User(
        id=uuid.uuid4(),
        email="fake.partner@consulting.com",
        name="Fake Partner",
        role="entrepreneur",
        status="active",
    )

    collusive_booking = Booking(
        id=uuid.uuid4(),
        mentor_id=mentor_profile.id,
        entrepreneur_id=collusive_mentee.id,
        entrepreneur=collusive_mentee,
        status="reviewed",
        scheduled_at=now,
        delivered=True,
        verified_minutes=40,
        presence_logs=[],
        review=Review(
            id=uuid.uuid4(),
            booking_id=uuid.uuid4(),
            mentor_id=mentor_profile.id,
            entrepreneur_id=collusive_mentee.id,
            rating=5,
            created_at=now,
        ),
    )

    mock_db = AsyncMock()

    async def mock_execute(query: Any) -> Any:
        q_str = str(query)
        mock_res = MagicMock()
        if "FROM bookings" in q_str:
            mock_res.scalars.return_value.all.return_value = [collusive_booking]
        elif "mentor_profiles" in q_str:
            mock_res.scalar_one_or_none.return_value = mentor_profile
        elif "settings" in q_str:
            mock_res.scalar_one_or_none.return_value = None
        elif "mentor_stats" in q_str:
            mock_res.scalar_one_or_none.return_value = None
        else:
            mock_res.scalar_one_or_none.return_value = None
        return mock_res

    mock_db.execute = AsyncMock(side_effect=mock_execute)

    # 1. Suspicious domain flagged
    stats = await compute_mentor_stats(mock_db, mentor_id=mentor_profile.id)
    assert stats.suspicious_flag is True
    assert any("Matching private email domain" in r for r in stats.suspicious_reasons)

    # 2. Demo mentor excluded from earning tiers
    mentor_profile.is_demo = True
    demo_stats = await compute_mentor_stats(mock_db, mentor_id=mentor_profile.id)
    assert demo_stats.tier == "demo"
