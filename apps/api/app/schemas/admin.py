"""Pydantic schemas for Super Admin endpoints (Tasks 12-17 / PRD §14, §30, §36)."""

import re
import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


# ---------------------------------------------------------------------------
# Task 12 — User Management (F-031)
# ---------------------------------------------------------------------------
class AdminUserResponse(BaseModel):
    """Admin view of a user record."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    name: str
    role: str
    status: str
    language: str | None = "roman_ur"
    force_password_change: bool = False
    program_id: uuid.UUID | None = None
    created_at: datetime | None = None

    @field_validator("force_password_change", mode="before")
    @classmethod
    def coerce_force_password_change(cls, v: Any) -> bool:
        return bool(v) if v is not None else False


class AdminCreateUserRequest(BaseModel):
    """Admin request to create a user with a generated temporary password."""

    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    role: Literal["entrepreneur", "mentor", "super_admin"]
    language: Literal["en", "ur", "roman_ur"] = "roman_ur"
    program_id: uuid.UUID | None = None


class AdminCreateUserResponse(BaseModel):
    """Admin response including temporary password for onboarding."""

    user: AdminUserResponse
    temporary_password: str


class AdminUpdateUserRequest(BaseModel):
    """Admin request to modify user role or status."""

    role: Literal["entrepreneur", "mentor", "super_admin"] | None = None
    status: Literal["active", "suspended", "pending"] | None = None
    name: str | None = Field(default=None, min_length=2, max_length=100)


class AdminResetPasswordResponse(BaseModel):
    """Response when admin resets a user's password."""

    user_id: uuid.UUID
    temporary_password: str


# ---------------------------------------------------------------------------
# Task 13 — Audit Log Viewer (F-032)
# ---------------------------------------------------------------------------
class AdminAuditLogResponse(BaseModel):
    """Admin view of an immutable audit log entry."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime
    actor_id: uuid.UUID | None = None
    action: str
    target_type: str | None = None
    target_id: str | None = None
    ip_address: str | None = None
    meta: dict[str, Any] | None = None


# ---------------------------------------------------------------------------
# Tasks 14 & 15 — Agent Run Explorer & Detail (F-033, F-034)
# ---------------------------------------------------------------------------
class AdminAgentRunResponse(BaseModel):
    """Admin summary of an agent workflow run."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    trace_id: str | None = None
    workflow: str
    user_id: uuid.UUID | None = None
    business_id: uuid.UUID | None = None
    status: str
    input_summary: str | None = None
    output_summary: str | None = None
    error: str | None = None
    started_at: datetime | None = None
    ended_at: datetime | None = None
    created_at: datetime


class AdminSpanResponse(BaseModel):
    """Execution span item in the run timeline tree."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    trace_id: str
    span_id: str
    parent_id: str | None = None
    span_type: str
    started_at: datetime | None = None
    ended_at: datetime | None = None
    data: dict[str, Any] | None = None
    error: dict[str, Any] | None = None


class AdminAgentRunDetailResponse(BaseModel):
    """Detailed view of an agent workflow run with all child spans."""

    run: AdminAgentRunResponse
    spans: list[AdminSpanResponse]


# ---------------------------------------------------------------------------
# Task 16 — System Settings & Kill Switch (F-035)
# ---------------------------------------------------------------------------
class SettingsResponse(BaseModel):
    """System-wide operational thresholds and flags."""

    agent_max_concurrent: int = 5
    agent_per_user_daily_limit: int = 5
    agent_kill_switch: bool = False
    rate_limit_per_minute: int = 100
    # Manual payment accounts shown to entrepreneurs (v3 P3). Empty means not set up.
    payment_account_title: str = ""
    payment_jazzcash_number: str = ""
    payment_easypaisa_number: str = ""
    payment_bank_name: str = ""
    payment_bank_iban: str = ""


class UpdateSettingsRequest(BaseModel):
    """Request to update system operational settings."""

    agent_max_concurrent: int | None = Field(default=None, ge=1, le=50)
    agent_per_user_daily_limit: int | None = Field(default=None, ge=1, le=100)
    agent_kill_switch: bool | None = None
    rate_limit_per_minute: int | None = Field(default=None, ge=10, le=10000)
    payment_account_title: str | None = Field(default=None, max_length=120)
    # Pakistani mobile wallet number, e.g. 0300-1234567 (dash optional). "" clears it.
    payment_jazzcash_number: str | None = Field(default=None, pattern=r"^(|03\d{2}-?\d{7})$")
    payment_easypaisa_number: str | None = Field(default=None, pattern=r"^(|03\d{2}-?\d{7})$")
    payment_bank_name: str | None = Field(default=None, max_length=120)
    # Pakistani IBAN: PK, 2 check digits, 4-letter bank code, 16 digits. "" clears it.
    payment_bank_iban: str | None = Field(default=None, pattern=r"^(|PK\d{2}[A-Z]{4}\d{16})$")


class KillSwitchResponse(BaseModel):
    """Current status of the emergency agent kill switch."""

    agent_kill_switch: bool


# ---------------------------------------------------------------------------
# Task 17 — Change Password (F-039)
# ---------------------------------------------------------------------------
class ChangePasswordRequest(BaseModel):
    """User password change request."""

    current_password: str = Field(min_length=1)
    new_password: str = Field(min_length=8)

    @field_validator("new_password")
    @classmethod
    def validate_new_password_complexity(cls, value: str) -> str:
        """Validate min 8 chars, 1 uppercase, 1 digit."""
        if not re.search(r"[A-Z]", value):
            raise ValueError("Password must contain at least one uppercase letter")
        if not re.search(r"\d", value):
            raise ValueError("Password must contain at least one digit")
        return value


# ---------------------------------------------------------------------------
# Task 44 — Mentor Approval & Verification (F-030 / PRD §10 W-006, §13.2)
# ---------------------------------------------------------------------------
class MentorVerificationCheckItem(BaseModel):
    """Status of an individual verification check for a mentor (Hunar v3 Phase 3)."""

    model_config = ConfigDict(from_attributes=True)

    check_key: str
    status: Literal["passed", "failed", "pending"]
    notes: str | None = None
    verified_by: uuid.UUID | None = None
    verified_at: datetime | None = None


class UpdateVerificationCheckRequest(BaseModel):
    """Admin update payload for a mentor verification check."""

    status: Literal["passed", "failed", "pending"]
    notes: str | None = Field(default=None, max_length=1000)


class PendingMentorApplicationItem(BaseModel):
    """Admin summary of a pending mentor application (F-030 / PRD §10 W-006)."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    name: str
    email: str
    city: str
    bio: str
    niches: list[str]
    languages: list[str]
    avatar_url: str | None = None
    user_status: str
    mentor_status: str
    years_of_experience: int | None = None
    outcome_statement: str | None = None
    intro_video_url: str | None = None
    portfolio_links: list[str] = Field(default_factory=list)
    checks: list[MentorVerificationCheckItem] = Field(default_factory=list)
    created_at: datetime


class MentorApprovalActionResponse(BaseModel):
    """Admin response for approving or declining a mentor application (F-030 / PRD §10 W-006)."""

    id: uuid.UUID
    user_id: uuid.UUID
    status: str
    message: str


# ---------------------------------------------------------------------------
# Manual Payments & Ledger (Hunar v3 Phase 3)
# ---------------------------------------------------------------------------
class ManualPaymentItemResponse(BaseModel):
    """Admin summary of a booking manual payment / receipt / payout state."""

    model_config = ConfigDict(from_attributes=True)

    booking_id: uuid.UUID
    entrepreneur_id: uuid.UUID
    entrepreneur_name: str
    mentor_id: uuid.UUID
    mentor_name: str
    service_title: str
    amount_pkr: int
    scheduled_at: datetime | None = None
    booking_status: str
    payment_mode: str
    receipt_url: str | None = None
    receipt_status: str
    receipt_note: str | None = None
    receipt_uploaded_at: datetime | None = None
    payment_status: str | None = None
    created_at: datetime


class ManualPaymentConfirmRequest(BaseModel):
    """Admin request to confirm a manual payment receipt."""

    note: str | None = Field(default=None, max_length=500)


class ManualPaymentRejectRequest(BaseModel):
    """Admin request to reject a manual payment receipt."""

    reason: str = Field(..., min_length=3, max_length=500)


class ManualPayoutRequest(BaseModel):
    """Admin request to record payout disbursement to a mentor."""

    reference: str = Field(
        ...,
        min_length=2,
        max_length=200,
        description="Bank / Easypaisa / JazzCash transaction ref",
    )
    note: str | None = Field(default=None, max_length=500)


class PaymentLedgerItemResponse(BaseModel):
    """Item in the auditable payments ledger."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    booking_id: uuid.UUID
    kind: str
    amount_pkr: int
    fee_pkr: int
    reference: str | None = None
    status: str
    created_by: uuid.UUID | None = None
    created_at: datetime


# ---------------------------------------------------------------------------
# Task 96 — Admin Pilot Funnel Dashboard (v3 Phase 5)
# ---------------------------------------------------------------------------
class PilotParticipantItem(BaseModel):
    """Participant in the active pilot cohort."""

    user_id: uuid.UUID
    name: str
    email: str
    business_name: str | None = None
    niche: str | None = None
    city: str | None = None
    stage: str
    plan_approved: bool = False
    posts_published: int = 0
    sessions_booked: int = 0
    sessions_completed: int = 0
    joined_at: datetime


class PilotDashboardResponse(BaseModel):
    """Comprehensive pilot cohort metrics and conversion funnel."""

    program_id: uuid.UUID | None = None
    program_name: str = "Hunar Pilot Cohort 2026"
    invite_code: str = "PILOT2026"
    total_signed_up: int
    plan_approved_count: int
    first_post_count: int
    first_session_booked_count: int
    first_session_completed_count: int
    total_messages_sent: int
    support_chats_opened: int
    error_count: int
    feedback_count: int
    avg_feedback_rating: float
    participants: list[PilotParticipantItem]
