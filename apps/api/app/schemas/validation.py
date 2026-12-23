"""Pydantic schemas for Idea Validator & Validation Report (F-006 / PRD §5.2, §36.12)."""

import uuid
from datetime import UTC, datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class CompetitorItem(BaseModel):
    """Competitor teardown item extracted/researched by Validator agent."""

    model_config = ConfigDict(from_attributes=True)

    name: str = Field(
        ..., min_length=1, max_length=200, description="Competitor brand or business name"
    )
    what_they_do_well: str = Field(
        ..., min_length=1, description="Their key strengths, offerings, or social proof"
    )
    gap_we_can_exploit: str = Field(
        ..., min_length=1, description="Under-served customer pain point or market gap"
    )
    source_url: str = Field(..., description="Source reference link or platform profile")


class ValidationReportResponse(BaseModel):
    """Validation report response schema."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    business_id: uuid.UUID
    competitors: list[CompetitorItem] = Field(default_factory=list)
    how_to_be_better: list[str] = Field(default_factory=list)
    confidence: Literal["low", "medium", "high"] = "medium"
    demand_summary: str = ""
    pricing_insight: str = ""
    reasoning: str = ""
    what_we_could_not_verify: list[str] = Field(
        default_factory=list,
        description="List of factual assumptions or localized details that could not be independently verified.",
    )
    sources_consulted: list[str] = Field(
        default_factory=list,
        description="Public market sources, directories, or platforms evaluated during validation.",
    )
    confidence_explanation: str = Field(
        default="",
        description="Explicit explanation of why this confidence level was assigned.",
    )
    critic_objections: list[str] = Field(
        default_factory=list,
        description="Concerns and challenges raised by the Critic agent during the review pass.",
    )
    critic_verdict_changed: bool = Field(
        default=False,
        description="Whether the Critic agent caused the initial confidence rating to be downgraded.",
    )
    generated_by: Literal["ai", "template"] | None = Field(
        default=None, description="Who wrote it: the LLM or a rule-based fallback (template)."
    )
    created_at: datetime = Field(default_factory=lambda: datetime.now(UTC))
    updated_at: datetime | None = None

    @field_validator(
        "what_we_could_not_verify", "sources_consulted", "critic_objections", mode="before"
    )
    @classmethod
    def _none_to_empty_list(cls, v: Any) -> Any:
        return [] if v is None else v

    @field_validator("confidence_explanation", mode="before")
    @classmethod
    def _none_to_empty_str(cls, v: Any) -> Any:
        return "" if v is None else v

    @field_validator("critic_verdict_changed", mode="before")
    @classmethod
    def _none_to_false(cls, v: Any) -> Any:
        return False if v is None else v


class GenerateValidationReportRequest(BaseModel):
    """Optional parameters to trigger or refresh validation analysis."""

    force_refresh: bool = Field(
        default=False, description="Re-run agent even if cached report exists"
    )
