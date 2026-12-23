"""AI post editor: propose, accept, restore, scoping, limit, flag (v3 P1 acceptance)."""

import uuid
from datetime import UTC, date, datetime
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException

from app.agents.budget import DailyLimitReachedError
from app.models.business import Business
from app.models.content import ContentCalendar, ContentItem, ContentItemVersion
from app.models.feature_flag import FeatureFlag
from app.models.user import User
from app.schemas.content import AcceptPostVersionRequest, AiEditRequest, PostFields
from app.services.post_editor import (
    accept_post_version,
    propose_ai_edit,
    restore_post_version,
)

LONG_CAPTION = (
    "Aaj hum ne naye glazed mugs banaye. Har mug haath se paint hota hai. "
    "Multan ki mitti se bana hai. Order ke liye DM karein. Delivery poore Pakistan mein."
)


def _user() -> User:
    return User(id=uuid.uuid4(), email="sara@hunar.pk", name="Sara", role="entrepreneur")


def _setup() -> tuple[User, Business, ContentItem, ContentCalendar]:
    owner = _user()
    business = Business(
        id=uuid.uuid4(),
        owner_id=owner.id,
        name="Sara Terracotta",
        niche="ceramics",
        city="Multan",
        budget_pkr=40000,
        hours_per_week=25,
        platforms=["instagram"],
    )
    calendar = ContentCalendar(id=uuid.uuid4(), business_id=business.id, status="approved")
    item = ContentItem(
        id=uuid.uuid4(),
        calendar_id=calendar.id,
        day=3,
        date=date(2026, 11, 3),
        platform=["instagram"],
        format="reel",
        pillar="product_showcase",
        goal="awareness",
        hook="Glazed mugs are here",
        caption=LONG_CAPTION,
        cta="DM 'ORDER'",
        hashtags=["#ceramicspk"],
        status="draft",
    )
    return owner, business, item, calendar


def _result(**values: Any) -> MagicMock:
    row = MagicMock()
    for name, value in values.items():
        getattr(row, name).return_value = value
    return row


def _db(*results: MagicMock, flag: FeatureFlag | None = None) -> tuple[AsyncMock, list[Any]]:
    added: list[Any] = []
    db = AsyncMock()
    db.add = MagicMock(side_effect=added.append)
    db.get = AsyncMock(return_value=flag)
    db.execute = AsyncMock(side_effect=[*results, _result(scalar=0)])
    return db, added


def _owned(business: Business, item: ContentItem, calendar: ContentCalendar) -> list[MagicMock]:
    return [_result(scalar_one_or_none=business), _result(one_or_none=(item, calendar))]


@pytest.mark.asyncio
async def test_make_it_shorter_returns_a_shorter_caption_and_saves_nothing() -> None:
    owner, business, item, calendar = _setup()
    db, added = _db(*_owned(business, item, calendar))

    with patch("app.agents.runner.record_audit_log", new_callable=AsyncMock):
        proposal = await propose_ai_edit(
            db, business.id, item.id, owner, AiEditRequest(instruction="make it shorter")
        )

    assert len(proposal.after.caption) < len(proposal.before.caption)
    assert proposal.after.hook == proposal.before.hook
    assert proposal.generated_by == "template"  # no LLM key in tests: rule-based edit
    assert item.caption == LONG_CAPTION
    assert not any(isinstance(obj, ContentItemVersion) for obj in added)


@pytest.mark.asyncio
async def test_accept_saves_the_post_keeps_the_original_and_audits() -> None:
    owner, business, item, calendar = _setup()
    db, added = _db(*_owned(business, item, calendar), _result(scalar_one_or_none=None))
    fields = PostFields(
        hook="Glazed mugs are here", caption="Short caption.", cta="DM", hashtags=[]
    )

    with patch("app.services.post_editor.record_audit_log", new_callable=AsyncMock) as audit:
        result = await accept_post_version(
            db,
            business.id,
            item.id,
            owner,
            AcceptPostVersionRequest(fields=fields, source="ai", instruction="make it shorter"),
        )

    versions = [obj for obj in added if isinstance(obj, ContentItemVersion)]
    assert result.caption == "Short caption."
    assert [v.instruction for v in versions] == ["Original", "make it shorter"]
    assert versions[0].fields_json["caption"] == LONG_CAPTION
    assert audit.call_args.kwargs["action"] == "content.ai_edit.accepted"


@pytest.mark.asyncio
async def test_restore_puts_an_older_version_back() -> None:
    owner, business, item, calendar = _setup()
    item.caption = "Edited caption"
    old = ContentItemVersion(
        id=uuid.uuid4(),
        content_item_id=item.id,
        fields_json=PostFields(hook="Old hook", caption=LONG_CAPTION, cta="DM").model_dump(),
        source="user",
        created_at=datetime(2026, 11, 1, tzinfo=UTC),
    )
    db, added = _db(*_owned(business, item, calendar), _result(scalar_one_or_none=old))

    with patch("app.services.post_editor.record_audit_log", new_callable=AsyncMock):
        result = await restore_post_version(db, business.id, item.id, old.id, owner)

    assert result.caption == LONG_CAPTION
    assert result.hook == "Old hook"
    assert any(isinstance(obj, ContentItemVersion) for obj in added)


@pytest.mark.asyncio
async def test_another_entrepreneur_cannot_edit_her_post() -> None:
    _owner, business, item, _calendar = _setup()
    db, _ = _db(_result(scalar_one_or_none=business))

    with pytest.raises(HTTPException) as exc:
        await propose_ai_edit(
            db, business.id, item.id, _user(), AiEditRequest(instruction="shorter")
        )

    assert exc.value.status_code == 403


@pytest.mark.asyncio
async def test_daily_limit_reached_refuses_the_edit(monkeypatch: pytest.MonkeyPatch) -> None:
    owner, business, item, calendar = _setup()
    db, _ = _db(*_owned(business, item, calendar))

    async def limit_reached(db: object, user_id: object, workflow: str) -> None:
        raise DailyLimitReachedError(5, datetime.now(UTC))

    monkeypatch.setattr("app.agents.runner.check_daily_budget", limit_reached)
    with pytest.raises(DailyLimitReachedError):
        await propose_ai_edit(
            db, business.id, item.id, owner, AiEditRequest(instruction="shorter")
        )


@pytest.mark.asyncio
async def test_switched_off_editor_is_refused() -> None:
    owner, business, item, _calendar = _setup()
    db, _ = _db(flag=FeatureFlag(key="ai_post_editor", is_enabled=False))

    with pytest.raises(HTTPException) as exc:
        await propose_ai_edit(
            db, business.id, item.id, owner, AiEditRequest(instruction="shorter")
        )

    assert exc.value.status_code == 403
