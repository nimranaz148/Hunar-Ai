"""AI post editor: propose, accept, list versions, restore (v3 P1).

The AI only proposes. A post changes when she accepts, and every accepted state is kept in
content_item_versions so she can go back to any earlier one.
"""

import uuid
from datetime import UTC, datetime
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.budget import remaining_runs
from app.agents.content_team import run_qa_agent
from app.agents.post_editor import run_post_editor
from app.agents.runner import run_traced
from app.core.audit import record_audit_log
from app.models.business import Business
from app.models.content import ContentCalendar, ContentItem, ContentItemVersion
from app.models.user import User
from app.schemas.content import (
    AcceptPostVersionRequest,
    AiEditProposalResponse,
    AiEditRequest,
    ContentItemResponse,
    ContentItemVersionResponse,
    PostFields,
)
from app.services.business import get_business_by_id
from app.services.content import _business_context
from app.services.feature_flags import ensure_enabled

FIELD_NAMES = tuple(PostFields.model_fields)


async def _own_item(
    db: AsyncSession, business_id: uuid.UUID, item_id: uuid.UUID, user: User
) -> tuple[Business, ContentItem, ContentCalendar]:
    business = await get_business_by_id(db, business_id, user)
    row = (
        await db.execute(
            select(ContentItem, ContentCalendar)
            .join(ContentCalendar, ContentItem.calendar_id == ContentCalendar.id)
            .where(ContentItem.id == item_id, ContentCalendar.business_id == business.id)
        )
    ).one_or_none()
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Content item not found for this business.")
    item, calendar = row
    return business, item, calendar


def _fields_of(item: ContentItem) -> PostFields:
    return PostFields(
        hook=item.hook or "",
        caption=item.caption or "",
        cta=item.cta or "",
        hashtags=list(item.hashtags or []),
        image_prompt=item.image_prompt,
    )


def _apply(item: ContentItem, fields: PostFields) -> None:
    item.hook = fields.hook
    item.caption = fields.caption
    item.cta = fields.cta
    item.hashtags = fields.hashtags
    if fields.image_prompt is not None:
        item.image_prompt = fields.image_prompt
    item.updated_at = datetime.now(UTC)


def _weekly_theme(calendar: ContentCalendar, day: int) -> Any:
    themes = calendar.weekly_themes or []
    week = (day - 1) // 7
    return themes[week] if 0 <= week < len(themes) else None


async def propose_ai_edit(
    db: AsyncSession,
    business_id: uuid.UUID,
    item_id: uuid.UUID,
    user: User,
    payload: AiEditRequest,
) -> AiEditProposalResponse:
    """Run PostEditor and Content QA on one post and return before/after. Saves no post change."""
    await ensure_enabled(db, "ai_post_editor", "The AI post editor")
    business, item, calendar = await _own_item(db, business_id, item_id, user)
    if item.status == "posted":
        raise HTTPException(status.HTTP_409_CONFLICT, "A posted item cannot be edited.")

    before = _fields_of(item)
    context = {
        **_business_context(business),
        "format": item.format,
        "pillar": item.pillar,
        "goal": item.goal,
        "weekly_theme": _weekly_theme(calendar, item.day),
    }
    allowed = set(payload.fields or FIELD_NAMES)

    async def _edit_and_check() -> tuple[PostFields, list[str]]:
        edited = await run_post_editor(before.model_dump(), payload.instruction, context)
        proposal = before.model_copy(
            update={k: v for k, v in edited.model_dump().items() if k in allowed and v is not None}
        )
        notes: list[str] = []
        fixes = await run_qa_agent(context, [{"day": item.day, **proposal.model_dump()}])
        if fix := fixes.get(item.day):
            proposal.caption = fix.corrected_caption
            notes.append(fix.problem)
        return proposal, notes

    (after, qa_notes), generated_by = await run_traced(
        db,
        "post_editor",
        user.id,
        business.id,
        _edit_and_check,
        input_summary=payload.instruction[:100],
    )
    await db.commit()
    remaining, limit = await remaining_runs(db, user.id)
    return AiEditProposalResponse(
        before=before,
        after=after,
        qa_notes=qa_notes,
        generated_by=generated_by,
        remaining_runs=remaining,
        daily_limit=limit,
    )


async def _add_version(
    db: AsyncSession,
    item: ContentItem,
    fields: PostFields,
    source: str,
    user: User,
    instruction: str | None,
) -> ContentItemVersion:
    version = ContentItemVersion(
        id=uuid.uuid4(),
        content_item_id=item.id,
        fields_json=fields.model_dump(),
        source=source,
        instruction=instruction,
        created_by=user.id,
        created_at=datetime.now(UTC),
    )
    db.add(version)
    return version


async def _has_versions(db: AsyncSession, item_id: uuid.UUID) -> bool:
    first = (
        await db.execute(
            select(ContentItemVersion.id)
            .where(ContentItemVersion.content_item_id == item_id)
            .limit(1)
        )
    ).scalar_one_or_none()
    return first is not None


async def accept_post_version(
    db: AsyncSession,
    business_id: uuid.UUID,
    item_id: uuid.UUID,
    user: User,
    payload: AcceptPostVersionRequest,
) -> ContentItemResponse:
    """Save the accepted fields on the post and keep them as a new version."""
    business, item, _ = await _own_item(db, business_id, item_id, user)
    if item.status == "posted":
        raise HTTPException(status.HTTP_409_CONFLICT, "A posted item cannot be edited.")

    # The first accept also keeps the original, so "restore" can always go back to it.
    if not await _has_versions(db, item.id):
        await _add_version(db, item, _fields_of(item), "user", user, "Original")

    version = await _add_version(
        db, item, payload.fields, payload.source, user, payload.instruction
    )
    _apply(item, payload.fields)
    if payload.source == "ai":
        item.generated_by = "ai"

    await record_audit_log(
        db=db,
        action="content.ai_edit.accepted" if payload.source == "ai" else "content_item.edited",
        actor_id=user.id,
        actor_role=user.role,
        target_type="content_item",
        target_id=str(item.id),
        meta={
            "business_id": str(business.id),
            "version_id": str(version.id),
            "instruction": payload.instruction,
        },
    )
    await db.commit()
    await db.refresh(item)
    return ContentItemResponse.model_validate(item)


async def list_post_versions(
    db: AsyncSession, business_id: uuid.UUID, item_id: uuid.UUID, user: User
) -> list[ContentItemVersionResponse]:
    _, item, _ = await _own_item(db, business_id, item_id, user)
    rows = (
        await db.execute(
            select(ContentItemVersion)
            .where(ContentItemVersion.content_item_id == item.id)
            .order_by(ContentItemVersion.created_at.desc())
        )
    ).scalars()
    return [ContentItemVersionResponse.model_validate(v) for v in rows]


async def restore_post_version(
    db: AsyncSession,
    business_id: uuid.UUID,
    item_id: uuid.UUID,
    version_id: uuid.UUID,
    user: User,
) -> ContentItemResponse:
    """Put an older version back. The restore itself becomes the newest version."""
    business, item, _ = await _own_item(db, business_id, item_id, user)
    if item.status == "posted":
        raise HTTPException(status.HTTP_409_CONFLICT, "A posted item cannot be edited.")
    version = (
        await db.execute(
            select(ContentItemVersion).where(
                ContentItemVersion.id == version_id,
                ContentItemVersion.content_item_id == item.id,
            )
        )
    ).scalar_one_or_none()
    if version is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Version not found for this post.")

    fields = PostFields.model_validate(version.fields_json)
    await _add_version(
        db, item, fields, "user", user, f"Restored version from {version.created_at:%d %b %H:%M}"
    )
    _apply(item, fields)
    await record_audit_log(
        db=db,
        action="content_item.version_restored",
        actor_id=user.id,
        actor_role=user.role,
        target_type="content_item",
        target_id=str(item.id),
        meta={"business_id": str(business.id), "restored_version_id": str(version.id)},
    )
    await db.commit()
    await db.refresh(item)
    return ContentItemResponse.model_validate(item)
