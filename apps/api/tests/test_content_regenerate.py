"""Regenerate template outlines and posts with AI (v3 P0.3)."""

import uuid
from datetime import date
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException

from app.agents.content_team import QAFix, WrittenPost
from app.models.business import Business
from app.models.content import ContentCalendar, ContentItem
from app.models.user import User
from app.services.content import regenerate_content_item, regenerate_content_outline


def _user() -> User:
    return User(id=uuid.uuid4(), email="sara@hunar.pk", name="Sara", role="entrepreneur")


def _business(owner: User) -> Business:
    return Business(
        id=uuid.uuid4(),
        owner_id=owner.id,
        name="Sara Terracotta",
        niche="ceramics",
        city="Multan",
        budget_pkr=40000,
        hours_per_week=25,
        platforms=["instagram"],
    )


def _db(*results: Any) -> AsyncMock:
    """Each db.execute() returns the next object from scalar_one_or_none()."""
    db = AsyncMock()
    db.add = MagicMock()
    rows = []
    for value in results:
        row = MagicMock()
        row.scalar_one_or_none.return_value = value
        rows.append(row)
    db.execute = AsyncMock(side_effect=rows)
    return db


def _item(calendar_id: uuid.UUID, status: str = "draft") -> ContentItem:
    return ContentItem(
        id=uuid.uuid4(),
        calendar_id=calendar_id,
        day=3,
        date=date(2026, 11, 3),
        platform=["instagram"],
        format="reel",
        pillar="product_showcase",
        goal="awareness",
        hook="Day 3: Glazed mugs",
        caption="Template caption",
        cta="DM 'ORDER'",
        hashtags=["#ceramicspk"],
        status=status,
        generated_by="template",
    )


@pytest.mark.asyncio
async def test_template_post_is_rewritten_and_marked_ai() -> None:
    owner = _user()
    business = _business(owner)
    item = _item(uuid.uuid4())
    db = _db(business, item)
    post = WrittenPost(
        day=3, hook="New hook", caption="AI caption", cta="WhatsApp karein", hashtags=["#multan"]
    )

    with (
        patch("app.services.content.run_writer_agent", AsyncMock(return_value={3: post})),
        patch(
            "app.services.content.run_qa_agent",
            AsyncMock(
                return_value={3: QAFix(day=3, problem="claim", corrected_caption="Safe caption")}
            ),
        ),
        patch("app.agents.runner.record_audit_log", new_callable=AsyncMock),
        patch("app.services.content.record_audit_log", new_callable=AsyncMock) as audit,
    ):
        result = await regenerate_content_item(db, business.id, item.id, owner)

    assert result.generated_by == "ai"
    assert result.caption == "Safe caption"
    assert result.hook == "New hook"
    assert audit.call_args.kwargs["action"] == "content_item.regenerated"


@pytest.mark.asyncio
async def test_post_stays_template_when_ai_is_still_down() -> None:
    owner = _user()
    business = _business(owner)
    item = _item(uuid.uuid4())
    db = _db(business, item)

    with (
        patch("app.services.content.run_writer_agent", AsyncMock(return_value={})),
        patch("app.services.content.run_qa_agent", AsyncMock(return_value={})),
        patch("app.agents.runner.record_audit_log", new_callable=AsyncMock),
        patch("app.services.content.record_audit_log", new_callable=AsyncMock),
    ):
        result = await regenerate_content_item(db, business.id, item.id, owner)

    assert result.generated_by == "template"
    assert result.caption == "Template caption"


@pytest.mark.asyncio
async def test_another_entrepreneur_cannot_regenerate_her_post() -> None:
    owner, stranger = _user(), _user()
    business = _business(owner)
    db = _db(business)

    with pytest.raises(HTTPException) as exc:
        await regenerate_content_item(db, business.id, uuid.uuid4(), stranger)

    assert exc.value.status_code == 403


@pytest.mark.asyncio
async def test_approved_outline_is_not_regenerated() -> None:
    owner = _user()
    business = _business(owner)
    calendar = ContentCalendar(id=uuid.uuid4(), business_id=business.id, status="approved")
    db = _db(business, calendar)

    with pytest.raises(HTTPException) as exc:
        await regenerate_content_outline(db, business.id, owner)

    assert exc.value.status_code == 409
