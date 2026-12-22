"""Pydantic schemas for Track Record, Tiers, and Founder Record (v3 Phase 6 Tasks 100-102)."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class MentorStatsResponse(BaseModel):
    """Server-computed mentor track record and tier information (Task 100, 101)."""

    model_config = ConfigDict(from_attributes=True)

    mentor_id: uuid.UUID
    sessions_completed: int = 0
    total_verified_minutes: int = 0
    unique_mentees_helped: int = 0
    repeat_mentee_rate: float = 0.0
    rating: float = 0.0
    review_count: int = 0
    response_time_minutes: int = 0
    on_time_rate: float = 1.0
    no_show_rate: float = 0.0
    cancel_rate: float = 0.0
    tier: str = "none"
    tier_override: str | None = None
    tier_override_reason: str | None = None
    effective_tier: str = "none"
    suspicious_flag: bool = False
    suspicious_reasons: list[str] = Field(default_factory=list)
    calculated_at: datetime


class FounderStatsResponse(BaseModel):
    """Server-computed founder record for entrepreneurs (Task 100)."""

    model_config = ConfigDict(from_attributes=True)

    entrepreneur_id: uuid.UUID
    plan_approved: bool = False
    posts_published: int = 0
    active_day_streak: int = 0
    sessions_attended: int = 0
    verified_session_minutes: int = 0
    confirmed_orders_count: int = 0
    share_with_mentor: bool = True
    calculated_at: datetime


class TierOverrideRequest(BaseModel):
    """Payload for Super Admin manual tier override (Task 101)."""

    tier: Literal["none", "rising", "trusted", "top", "demo"] = Field(
        ...,
        description="Target tier status",
    )
    reason: str = Field(
        ...,
        min_length=3,
        max_length=500,
        description="Audit reason for manual override",
    )


class StatsRecomputeResponse(BaseModel):
    """Summary of nightly stats batch computation (Task 100)."""

    mentors_computed: int
    founders_computed: int
    tier_changes: int
    timestamp: datetime
