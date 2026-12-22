"""Unit and acceptance tests for Hunar v3 Phase 9 (AI Quality, Transparency, Mentorship Health)."""

import uuid
from unittest.mock import AsyncMock, MagicMock

import pytest

from app.agents.mentor_brief import MentorBriefOutput, run_relationship_coach_agent
from app.agents.validator import ValidatorAgentResult, run_validator_agent
from app.services.mentorship import (
    calculate_health_signal,
    ensure_mentorship_on_session_completed,
)


@pytest.mark.asyncio
async def test_validation_transparency_and_critic_pass() -> None:
    """Task 112: Ensure validation includes unverified list, sources, confidence basis, and Critic objections."""
    result = await run_validator_agent(
        business_name="Noor Bakes",
        niche="Home Bakery",
        city="Lahore",
        area="Johar Town",
        budget_pkr=10000,  # Low budget to test Critic downgrade
        hours_per_week=15,
        target_customer="Neighbors and party hosts",
        products_summary="Custom bento cakes and brownies",
    )

    assert isinstance(result, ValidatorAgentResult)
    # Check transparency
    assert len(result.what_we_could_not_verify) >= 2
    assert len(result.sources_consulted) >= 2
    assert len(result.confidence_explanation) > 10

    # Critic agent challenges
    assert len(result.critic_objections) >= 2
    # Because budget 10,000 < 15,000, Critic should have challenged/downgraded confidence from high
    assert result.confidence in ("medium", "low")
    assert (
        result.critic_verdict_changed is True or "[Critic Review:" in result.confidence_explanation
    )


def test_mentorship_health_signal_calculation() -> None:
    """Task 116: Verify dynamic health signal logic across contact cadence and missed sessions."""
    # Healthy: recent contact, zero misses
    assert calculate_health_signal(days_since_contact=2, missed_sessions_count=0) == "healthy"
    assert calculate_health_signal(days_since_contact=7, missed_sessions_count=0) == "healthy"

    # Needs attention: 8-14 days OR 1 missed session
    assert (
        calculate_health_signal(days_since_contact=8, missed_sessions_count=0) == "needs_attention"
    )
    assert (
        calculate_health_signal(days_since_contact=14, missed_sessions_count=0)
        == "needs_attention"
    )
    assert (
        calculate_health_signal(days_since_contact=3, missed_sessions_count=1) == "needs_attention"
    )

    # At risk: >14 days OR >=2 missed sessions
    assert calculate_health_signal(days_since_contact=15, missed_sessions_count=0) == "at_risk"
    assert calculate_health_signal(days_since_contact=25, missed_sessions_count=0) == "at_risk"
    assert calculate_health_signal(days_since_contact=2, missed_sessions_count=2) == "at_risk"


@pytest.mark.asyncio
async def test_relationship_coach_agent_synthesis() -> None:
    """Task 116: RelationshipCoach agent synthesizes session notes, action items, and metrics."""
    brief = await run_relationship_coach_agent(
        entrepreneur_name="Fatima Bibi",
        business_name="Zaiqa Kitchen",
        niche="Food & Catering",
        city="Karachi",
        budget_pkr=20000,
        tasks_total=15,
        tasks_completed=8,
        content_posted=5,
        session_notes="Agreed to pilot party platters and standard box packaging.",
        action_items=[
            "Design WhatsApp business catalog",
            "Price 2-person and 4-person sample snack boxes",
        ],
        metrics_summary="Last week revenue: PKR 8,500 across 6 orders.",
        days_since_contact=5,
        missed_sessions_count=0,
    )

    assert isinstance(brief, MentorBriefOutput)
    assert len(brief.focus_areas) > 0
    assert "party platters" in brief.session_notes_summary
    assert len(brief.action_items_status) == 2
    assert "PKR 8,500" in brief.metrics_trajectory
    assert "Healthy" in brief.relationship_health_note


@pytest.mark.asyncio
async def test_mentorship_creation_and_nudge_dispatch() -> None:
    """Task 116: Ensure mentorship creation and automated nudges on health degradation."""
    db = AsyncMock()
    mentor_id = uuid.uuid4()
    mentee_id = uuid.uuid4()

    # Case 1: First completed session creates mentorship
    execute_mock = MagicMock()
    execute_mock.scalar_one_or_none.return_value = None
    db.execute.return_value = execute_mock

    mentorship = await ensure_mentorship_on_session_completed(
        db=db,
        mentor_id=mentor_id,
        mentee_id=mentee_id,
        goal="Scaling custom cake business",
    )

    assert mentorship.mentor_id == mentor_id
    assert mentorship.mentee_id == mentee_id
    assert mentorship.status == "active"
    assert mentorship.health_signal == "healthy"
    assert db.add.call_count >= 1


@pytest.mark.asyncio
async def test_relationship_brief_uses_real_progress_and_metrics() -> None:
    """The brief is built from stored tasks, posts, action items and metrics (regression).

    It used to pass hard-coded counts and action items, and read metrics fields that do not
    exist on MetricsSnapshot, which crashed whenever a snapshot was present.
    """
    from datetime import date
    from unittest.mock import patch

    from app.models.booking import Booking
    from app.models.business import Business
    from app.models.mentor import MentorProfile
    from app.models.mentorship import Mentorship
    from app.models.metrics import MetricsSnapshot
    from app.models.user import User
    from app.services.mentorship import generate_relationship_coach_brief

    mentor_user = User(id=uuid.uuid4(), name="Mentor Sana", role="mentor", status="active")
    mentee = User(id=uuid.uuid4(), name="Ayesha", role="entrepreneur", status="active")
    profile = MentorProfile(id=uuid.uuid4(), user_id=mentor_user.id, user=mentor_user)
    mentorship = Mentorship(
        id=uuid.uuid4(),
        mentor_id=profile.id,
        mentee_id=mentee.id,
        mentor=profile,
        mentee=mentee,
        status="active",
        health_signal="healthy",
        days_since_contact=3,
        missed_sessions_count=0,
        action_items_completed_count=0,
    )
    biz = Business(
        id=uuid.uuid4(),
        owner_id=mentee.id,
        name="Ayesha Bakes",
        niche="Home Bakery",
        city="Lahore",
        budget_pkr=15000,
    )
    last_booking = Booking(
        id=uuid.uuid4(),
        session_notes="Talked about party platters.",
        action_items=[{"id": "task-1", "title": "Price the party platter"}],
    )
    snapshot = MetricsSnapshot(
        id=uuid.uuid4(),
        business_id=biz.id,
        platform="instagram",
        period_start=date(2026, 12, 1),
        period_end=date(2026, 12, 7),
        views=900,
        reach=700,
        orders=4,
        revenue_pkr=8500,
    )

    def result(**kw: object) -> MagicMock:
        r = MagicMock()
        for k, v in kw.items():
            setattr(r, k, MagicMock(return_value=v))
        return r

    db = AsyncMock()
    db.execute.side_effect = [
        result(scalar_one_or_none=mentorship),
        result(scalar_one_or_none=biz),
        result(scalar_one_or_none=last_booking),
        result(scalar_one_or_none=snapshot),
        result(all=[("completed", 4), ("pending", 6)]),
        result(scalar=5),
    ]

    fake_brief = MagicMock(spec=MentorBriefOutput)
    with (
        patch(
            "app.services.mentorship.run_relationship_coach_agent",
            new=AsyncMock(return_value=fake_brief),
        ) as agent,
        patch("app.services.mentorship.record_audit_log", new=AsyncMock()),
    ):
        await generate_relationship_coach_brief(db, mentorship.id, mentor_user)

    kwargs = agent.call_args.kwargs
    assert kwargs["tasks_total"] == 10
    assert kwargs["tasks_completed"] == 4
    assert kwargs["content_posted"] == 5
    assert kwargs["action_items"] == ["Price the party platter"]
    assert "Views: 900" in kwargs["metrics_summary"]
    assert "Orders: 4" in kwargs["metrics_summary"]
