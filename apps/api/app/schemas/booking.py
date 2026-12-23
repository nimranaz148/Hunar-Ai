"""Pydantic schemas for Bookings and Simulated Payments (PRD §5 F-019, §10 W-005, §13.2)."""

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class BookingCreateRequest(BaseModel):
    """Payload for creating a mentor service booking request."""

    service_id: uuid.UUID
    notes: str | None = Field(
        default=None, max_length=1000, description="Questions or goals for the session"
    )
    scheduled_at: datetime | None = Field(
        default=None, description="Optional preferred session timestamp"
    )
    payment_mode: str = Field(default="demo", description="Payment mode: 'demo' or 'manual'")


class PaymentSimResponse(BaseModel):
    """Simulated escrow payment representation."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    booking_id: uuid.UUID
    amount_pkr: int
    status: str
    created_at: datetime


class ActionItemItem(BaseModel):
    """A concrete, actionable task for the entrepreneur (v3 Phase 4)."""

    id: str
    title: str
    description: str | None = None
    status: str = "pending"


class BookingItemResponse(BaseModel):
    """Summary item in bookings list (PRD §5 F-019, F-020)."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    service_id: uuid.UUID
    service_title: str
    service_type: str
    mentor_id: uuid.UUID
    mentor_name: str
    mentor_avatar_url: str | None = None
    entrepreneur_id: uuid.UUID
    entrepreneur_name: str
    status: str
    amount_pkr: int
    duration_min: int
    scheduled_at: datetime | None = None
    created_at: datetime
    payment_status: str = "held"
    payment_mode: str = "demo"
    receipt_status: str = "none"
    verified_minutes: int = 0
    delivered: bool = False
    no_show: bool = False
    action_items: list[ActionItemItem] | None = None
    reminder_24h_sent: bool = False
    reminder_15m_sent: bool = False


class BookingReviewResponse(BaseModel):
    """Review and rating details for a completed session (PRD §5 F-041, §12.3)."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    booking_id: uuid.UUID
    mentor_id: uuid.UUID
    entrepreneur_id: uuid.UUID
    rating: int
    comment: str | None = None
    created_at: datetime


class BookingDetailResponse(BookingItemResponse):
    """Detailed booking view with full service context and payment state."""

    notes: str | None = None
    session_notes: str | None = None
    service_description: str
    payment_status: str
    payment_mode: str = "demo"
    meeting_url: str | None = None
    phone_contact: str | None = None
    receipt_url: str | None = None
    receipt_uploaded_at: datetime | None = None
    receipt_status: str = "none"
    receipt_note: str | None = None
    review: BookingReviewResponse | None = None
    updated_at: datetime | None = None


class MeetingLinkUpdateRequest(BaseModel):
    """Payload for mentor updating meeting link and/or phone fallback (Hunar v3 Phase 3)."""

    meeting_url: str | None = Field(
        default=None, max_length=500, description="Google Meet, Zoom, or WhatsApp call link"
    )
    phone_contact: str | None = Field(
        default=None, max_length=50, description="Direct phone or WhatsApp number fallback"
    )


class ReceiptUploadRequest(BaseModel):
    """Payload for mentee uploading payment receipt for manual payment (v3 Phase 3)."""

    receipt_url: str = Field(
        ..., min_length=5, max_length=500, description="URL or key of uploaded receipt image"
    )
    note: str | None = Field(
        default=None, max_length=500, description="Optional note or reference"
    )


class BookingUpdateRequest(BaseModel):
    """Payload for updating booking status or scheduling details (PRD §10 W-005, §13.2)."""

    status: str | None = Field(
        default=None, description="New status (e.g. cancelled, accepted, completed, declined)"
    )
    notes: str | None = Field(default=None, max_length=1000, description="Updated notes")
    session_notes: str | None = Field(
        default=None, max_length=2000, description="Notes from the completed session"
    )
    scheduled_at: datetime | None = Field(default=None, description="Scheduled session timestamp")


class SessionNotesCreateRequest(BaseModel):
    """Payload for submitting session notes and completing a session (PRD §5 F-027, §10 W-005, §13.2)."""

    session_notes: str = Field(
        ...,
        min_length=10,
        max_length=2000,
        description="Detailed guidance, recommendations, and next steps for the mentee (10-2000 characters)",
    )


class BookingReviewRequest(BaseModel):
    """Payload for submitting a mentor rating and review post-session (PRD §5 F-041, §10 W-005, §13.2)."""

    rating: int = Field(
        ...,
        ge=1,
        le=5,
        description="Rating from 1 (lowest) to 5 (highest) stars",
    )
    comment: str | None = Field(
        default=None,
        max_length=1000,
        description="Optional feedback comment (up to 1000 characters)",
    )


# ---------------------------------------------------------------------------
# Hunar v3 Phase 4 Schemas: Agora RTC, Presence, Usage, and Session Summary
# ---------------------------------------------------------------------------
class RoomTokenResponse(BaseModel):
    """Credentials and join window information for an Agora RTC mentoring room (v3 Phase 4)."""

    token: str
    channel_name: str
    uid: int
    app_id: str
    expires_at: datetime
    join_window_start: datetime
    join_window_end: datetime


class PresenceActionRequest(BaseModel):
    """Payload for logging room join or leave presence (v3 Phase 4)."""

    action: str = Field(
        ...,
        pattern="^(join|leave)$",
        description="'join' when user enters the room; 'leave' when user exits",
    )
    source: str = Field(
        default="client",
        pattern="^(client|webhook)$",
        description="Presence event source: 'client' or 'webhook'",
    )


class SessionPresenceResponse(BaseModel):
    """Presence log status and computed verified minutes (v3 Phase 4)."""

    booking_id: uuid.UUID
    verified_minutes: int
    delivered: bool
    no_show: bool
    last_action: str
    joined_at: datetime
    left_at: datetime | None = None


class AgoraUsageResponse(BaseModel):
    """Admin Agora RTC minutes consumption and 70% threshold guard (v3 Phase 4)."""

    month: str
    total_minutes_used: int
    free_allowance_minutes: int = 10000
    percentage_used: float
    warning_threshold_percent: float = 70.0
    is_warning: bool
    disclaimer: str = "Estimated minutes based on verified session presence. Actual billing may vary; verify in Agora Console."


class SessionSummaryResponse(BaseModel):
    """Structured action items generated by the SessionSummaryAgent (v3 Phase 4)."""

    booking_id: uuid.UUID
    session_notes: str
    action_items: list[ActionItemItem]
    generated_by: str = "SessionSummaryAgent"


class AddToPlanResponse(BaseModel):
    """Response when action items are added into the entrepreneur's launch plan."""

    added_count: int
    plan_id: uuid.UUID | None = None
    message: str


class ReminderProcessResponse(BaseModel):
    """Summary of scheduled reminder notifications dispatched (v3 Phase 4)."""

    reminders_24h_sent: int
    reminders_15m_sent: int


class PaymentAccountsResponse(BaseModel):
    """Where an entrepreneur sends a manual payment. configured=False: manual mode is off."""

    configured: bool
    account_title: str = ""
    jazzcash_number: str = ""
    easypaisa_number: str = ""
    bank_name: str = ""
    bank_iban: str = ""
