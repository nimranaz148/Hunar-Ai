"""API routes for mentorship relationship and health signals (v3 Phase 9 Task 116)."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.dependencies import require_role
from app.core.database import get_db
from app.models.user import User
from app.schemas.mentorship import (
    MentorshipBriefResponse,
    MentorshipResponse,
)
from app.services.mentorship import (
    generate_relationship_coach_brief,
    get_mentorship,
    list_mentorships,
    trigger_mentorship_health_check,
)

router = APIRouter(prefix="/mentorships", tags=["mentorships"])


@router.get(
    "",
    response_model=list[MentorshipResponse],
    summary="List mentorship relationships for authenticated user",
)
async def get_my_mentorships(
    db: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(require_role("entrepreneur", "mentor", "super_admin"))],
) -> list[MentorshipResponse]:
    """Retrieve all mentorship relationships for the caller."""
    return await list_mentorships(db=db, current_user=current_user)


@router.get(
    "/{mentorship_id}",
    response_model=MentorshipResponse,
    summary="Get single mentorship relationship details",
)
async def get_mentorship_by_id(
    mentorship_id: uuid.UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(require_role("entrepreneur", "mentor", "super_admin"))],
) -> MentorshipResponse:
    """Retrieve mentorship details including days since contact and health signal."""
    return await get_mentorship(db=db, mentorship_id=mentorship_id, current_user=current_user)


@router.post(
    "/{mentorship_id}/brief",
    response_model=MentorshipBriefResponse,
    summary="Generate next-session brief via RelationshipCoach agent",
)
async def create_relationship_coach_brief(
    mentorship_id: uuid.UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(require_role("mentor", "super_admin"))],
) -> MentorshipBriefResponse:
    """Draft mentor's next-session brief synthesizing past notes, action items, and metrics."""
    return await generate_relationship_coach_brief(
        db=db, mentorship_id=mentorship_id, current_user=current_user
    )


@router.post(
    "/{mentorship_id}/health-check",
    response_model=dict[str, str],
    summary="Evaluate health signal and send nudges if dropped",
)
async def run_health_check(
    mentorship_id: uuid.UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(require_role("mentor", "super_admin"))],
) -> dict[str, str]:
    """Recalculate health signal and notify participants if status drops to needs_attention or at_risk."""
    signal = await trigger_mentorship_health_check(db=db, mentorship_id=mentorship_id)
    await db.commit()
    return {"health_signal": signal}
