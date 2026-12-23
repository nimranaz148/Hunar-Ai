"""Pydantic schemas for feedback and client error reporting (v3 Phase 5)."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class FeedbackCreateRequest(BaseModel):
    """Payload for submitting participant feedback (v3 Phase 5 Task 97)."""

    context: Literal["session", "day_7", "general"] = Field(
        default="session",
        description="Feedback context: post-session, Day 7 prompt, or general app feedback",
    )
    booking_id: uuid.UUID | None = Field(
        default=None,
        description="Optional booking ID associated with session feedback",
    )
    rating: int | None = Field(
        default=None,
        ge=1,
        le=5,
        description="Rating from 1 (poor) to 5 (excellent)",
    )
    text: str | None = Field(
        default=None,
        max_length=2000,
        description="Participant's written feedback or suggestions",
    )


class FeedbackResponse(BaseModel):
    """Feedback item returned to clients and admin."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    user_name: str
    booking_id: uuid.UUID | None = None
    context: str
    rating: int | None = None
    text: str | None = None
    created_at: datetime


class ClientErrorCreateRequest(BaseModel):
    """Payload for client-side crash/error telemetry (v3 Phase 5 Task 98)."""

    message: str = Field(..., min_length=1, max_length=2000, description="Error message")
    stack: str | None = Field(default=None, max_length=5000, description="Component stack trace")
    url: str = Field(..., max_length=500, description="Page URL where error occurred")
    user_agent: str | None = Field(default=None, max_length=500, description="Browser user agent")


class ClientErrorResponse(BaseModel):
    """Client error item for Super Admin pilot monitoring."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID | None = None
    message: str
    stack: str | None = None
    url: str
    user_agent: str | None = None
    created_at: datetime
