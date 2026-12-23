"""Acceptance tests for Hunar v3 Phase 5 (Tasks 95-99: Pilot Instrumentation, Cohort Funnel, Feedback, Client Errors)."""

import uuid
from datetime import UTC, datetime
from typing import Any
from unittest.mock import AsyncMock, MagicMock

import pytest
from httpx import ASGITransport, AsyncClient

from app.auth.dependencies import get_current_user
from app.auth.jwt import create_access_token
from app.auth.password import hash_password
from app.core.database import get_db
from app.main import app
from app.models.business import Business
from app.models.feedback import ClientError, Feedback
from app.models.mentor import MentorProfile
from app.models.program import Program
from app.models.user import User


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
        is_demo=False,
    )


@pytest.fixture
def pilot_program() -> Program:
    return Program(
        id=uuid.uuid4(),
        name="Hunar Pilot Cohort 2026",
        invite_code="PILOT2026",
        is_pilot=True,
    )


@pytest.fixture
def pilot_entrepreneur(pilot_program: Program) -> User:
    return User(
        id=uuid.uuid4(),
        email="pilot_user@hunar.pk",
        name="Zainab Pilot",
        role="entrepreneur",
        password_hash=hash_password("PilotPass123!"),
        status="active",
        language="roman_ur",
        force_password_change=False,
        program_id=pilot_program.id,
        program=pilot_program,
        is_demo=False,
        created_at=datetime.now(UTC),
    )


@pytest.fixture
def demo_mentor_user() -> User:
    return User(
        id=uuid.uuid4(),
        email="demo_mentor@hunar.pk",
        name="Demo Mentor Ali",
        role="mentor",
        password_hash=hash_password("MentorPass123!"),
        status="active",
        language="en",
        force_password_change=False,
        is_demo=True,
    )


@pytest.fixture
def real_mentor_user() -> User:
    return User(
        id=uuid.uuid4(),
        email="real_mentor@hunar.pk",
        name="Real Mentor Ayesha",
        role="mentor",
        password_hash=hash_password("MentorPass123!"),
        status="active",
        language="en",
        force_password_change=False,
        is_demo=False,
    )


# ---------------------------------------------------------------------------
# Task 95: Pilot Cohort & Demo Data Separation Tests
# ---------------------------------------------------------------------------
@pytest.mark.asyncio
async def test_demo_mentors_filtered_for_pilot_users(
    pilot_entrepreneur: User,
    demo_mentor_user: User,
    real_mentor_user: User,
) -> None:
    """Pilot users and requests with hide_demo=True exclude demo mentors (Task 95)."""
    real_prof = MentorProfile(
        id=uuid.uuid4(),
        user_id=real_mentor_user.id,
        user=real_mentor_user,
        bio="Real verified mentor",
        niches=["Home Bakery"],
        languages=["Urdu", "English"],
        city="Karachi",
        rating=5.0,
        review_count=2,
        status="active",
        is_demo=False,
    )

    # The DB returns only real_prof; we also check the SQL itself excludes demo mentors.
    executed_sql: list[str] = []

    async def capture_execute(query: Any, *args: Any, **kwargs: Any) -> Any:
        executed_sql.append(str(query))
        return MagicMock(
            scalars=MagicMock(return_value=MagicMock(all=MagicMock(return_value=[real_prof])))
        )

    mock_db = AsyncMock()
    mock_db.execute.side_effect = capture_execute

    app.dependency_overrides[get_db] = lambda: mock_db
    app.dependency_overrides[get_current_user] = lambda: pilot_entrepreneur

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.get(
            "/api/v1/mentors?hide_demo=true",
            headers=auth_headers(pilot_entrepreneur),
        )
        assert res.status_code == 200, res.text
        data = res.json()
        items = data.get("items", data)
        assert len(items) == 1
        assert items[0]["name"] == "Real Mentor Ayesha"
        assert items[0]["is_demo"] is False
        assert any("is_demo" in sql for sql in executed_sql), (
            "hide_demo=true must add an is_demo filter to the mentor query"
        )

    app.dependency_overrides.clear()


# ---------------------------------------------------------------------------
# Task 96: Pilot Cohort Conversion Funnel & Admin Dashboard Tests
# ---------------------------------------------------------------------------
@pytest.mark.asyncio
async def test_pilot_dashboard_metrics_and_funnel(
    admin_user: User,
    pilot_program: Program,
    pilot_entrepreneur: User,
) -> None:
    """Super Admin gets pilot conversion funnel and participant telemetry (Task 96)."""

    # Build participant progression
    biz = Business(
        id=uuid.uuid4(),
        owner_id=pilot_entrepreneur.id,
        program_id=pilot_program.id,
        name="Zainab Crafts",
        niche="Handmade & Crafts",
        city="Multan",
        budget_pkr=20000,
        hours_per_week=10,
        languages=["Urdu"],
        platforms=["Instagram"],
    )
    mock_db = AsyncMock()

    # Helper mock dispatch for pilot dashboard queries
    async def mock_execute(query: Any) -> Any:
        q_str = str(query)
        mock_result = MagicMock()
        if "programs" in q_str:
            mock_result.scalars.return_value.first.return_value = pilot_program
        elif "businesses" in q_str:
            mock_result.scalars.return_value.all.return_value = [biz]
        elif "launch_plans" in q_str:
            mock_result.scalars.return_value.all.return_value = [biz.id]
        elif "content_items" in q_str:
            mock_result.all.return_value = [(biz.id, 3)]
        elif "bookings" in q_str:
            mock_result.all.return_value = [(pilot_entrepreneur.id, 2, 1)]
        elif "messages" in q_str:
            mock_result.scalar.return_value = 14
        elif "conversations" in q_str:
            mock_result.scalar.return_value = 2
        elif "client_errors" in q_str:
            mock_result.scalar.return_value = 1
        elif "feedback" in q_str:
            mock_result.one.return_value = (4, 4.5)
        elif "users" in q_str:
            mock_result.scalars.return_value.all.return_value = [pilot_entrepreneur]
        else:
            mock_result.scalars.return_value.all.return_value = []
            mock_result.scalars.return_value.first.return_value = None
            mock_result.scalar.return_value = 0
        return mock_result

    mock_db.execute = AsyncMock(side_effect=mock_execute)

    app.dependency_overrides[get_db] = lambda: mock_db
    app.dependency_overrides[get_current_user] = lambda: admin_user

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.get(
            "/api/v1/admin/pilot/dashboard",
            headers=auth_headers(admin_user),
        )
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["invite_code"] == "PILOT2026"
        assert data["total_signed_up"] == 1
        assert data["plan_approved_count"] == 1
        assert data["first_post_count"] == 1
        assert data["first_session_booked_count"] == 1
        assert data["first_session_completed_count"] == 1
        assert data["total_messages_sent"] == 14
        assert data["support_chats_opened"] == 2
        assert len(data["participants"]) == 1
        assert data["participants"][0]["name"] == "Zainab Pilot"
        assert data["participants"][0]["posts_published"] == 3

    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_pilot_dashboard_unauthorized_for_entrepreneur(
    pilot_entrepreneur: User,
) -> None:
    """Non-admin user cannot access admin pilot dashboard (Task 96)."""
    mock_db = AsyncMock()
    app.dependency_overrides[get_db] = lambda: mock_db
    app.dependency_overrides[get_current_user] = lambda: pilot_entrepreneur

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.get(
            "/api/v1/admin/pilot/dashboard",
            headers=auth_headers(pilot_entrepreneur),
        )
        assert res.status_code == 403

    app.dependency_overrides.clear()


# ---------------------------------------------------------------------------
# Task 97: Feedback Submission & Listing Tests
# ---------------------------------------------------------------------------
@pytest.mark.asyncio
async def test_feedback_submission_and_scoping(
    pilot_entrepreneur: User,
    admin_user: User,
) -> None:
    """Participants can submit 1-tap feedback and super admins can query all (Task 97)."""
    feedback_entry = Feedback(
        id=uuid.uuid4(),
        user_id=pilot_entrepreneur.id,
        user=pilot_entrepreneur,
        context="session",
        rating=5,
        text="The mentor answered all my packaging questions!",
        created_at=datetime.now(UTC),
    )

    mock_db = AsyncMock()

    # 1. Post feedback
    app.dependency_overrides[get_db] = lambda: mock_db
    app.dependency_overrides[get_current_user] = lambda: pilot_entrepreneur

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.post(
            "/api/v1/feedback",
            headers=auth_headers(pilot_entrepreneur),
            json={
                "context": "session",
                "rating": 5,
                "text": "The mentor answered all my packaging questions!",
            },
        )
        assert res.status_code == 201, res.text
        data = res.json()
        assert data["context"] == "session"
        assert data["rating"] == 5
        assert data["text"] == "The mentor answered all my packaging questions!"

    # 2. Get feedback list as Super Admin
    mock_db.execute.side_effect = [
        MagicMock(scalar=MagicMock(return_value=1)),  # Count
        MagicMock(
            scalars=MagicMock(return_value=MagicMock(all=MagicMock(return_value=[feedback_entry])))
        ),
    ]
    app.dependency_overrides[get_current_user] = lambda: admin_user

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.get(
            "/api/v1/feedback?context=session&min_rating=4",
            headers=auth_headers(admin_user),
        )
        assert res.status_code == 200, res.text
        list_data = res.json()
        assert list_data["total"] == 1
        assert len(list_data["items"]) == 1
        assert list_data["items"][0]["user_name"] == "Zainab Pilot"

    app.dependency_overrides.clear()


# ---------------------------------------------------------------------------
# Task 98: Client Error Telemetry Tests
# ---------------------------------------------------------------------------
@pytest.mark.asyncio
async def test_client_error_logging_and_admin_view(
    admin_user: User,
    pilot_entrepreneur: User,
) -> None:
    """Client error telemetry logs uncaught errors and admin views them (Task 98)."""
    now = datetime.now(UTC)
    logged_error = ClientError(
        id=uuid.uuid4(),
        user_id=pilot_entrepreneur.id,
        message="Uncaught TypeError: Cannot read property 'map' of undefined",
        stack="at MentorCard.tsx:42:15",
        url="https://hunar.pk/mentors",
        user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
        created_at=now,
    )

    mock_db = AsyncMock()

    # 1. Post client error (public or authenticated)
    app.dependency_overrides[get_db] = lambda: mock_db
    app.dependency_overrides[get_current_user] = lambda: pilot_entrepreneur

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.post(
            "/api/v1/system/client-errors",
            json={
                "message": "Uncaught TypeError: Cannot read property 'map' of undefined",
                "stack": "at MentorCard.tsx:42:15",
                "url": "https://hunar.pk/mentors",
                "user_agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
            },
        )
        assert res.status_code == 201, res.text
        data = res.json()
        assert data["message"] == "Uncaught TypeError: Cannot read property 'map' of undefined"
        assert data["url"] == "https://hunar.pk/mentors"

    # 2. Super Admin views pilot errors
    mock_db.execute.side_effect = [
        MagicMock(scalar=MagicMock(return_value=1)),  # Count
        MagicMock(
            scalars=MagicMock(return_value=MagicMock(all=MagicMock(return_value=[logged_error])))
        ),
    ]
    app.dependency_overrides[get_current_user] = lambda: admin_user

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.get(
            "/api/v1/admin/pilot/errors",
            headers=auth_headers(admin_user),
        )
        assert res.status_code == 200, res.text
        err_data = res.json()
        assert err_data["total"] == 1
        assert len(err_data["items"]) == 1
        assert "TypeError" in err_data["items"][0]["message"]

    # 3. Non-admin forbidden
    app.dependency_overrides[get_current_user] = lambda: pilot_entrepreneur
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.get(
            "/api/v1/admin/pilot/errors",
            headers=auth_headers(pilot_entrepreneur),
        )
        assert res.status_code == 403

    app.dependency_overrides.clear()
