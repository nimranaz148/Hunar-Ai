"""Messaging schemas: conversations, messages, reports, blocks, admin review, broadcasts (v3 P2)."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

ConversationType = Literal["booking", "support", "announcement"]
ConversationStatus = Literal["open", "resolved", "closed"]


class ParticipantInfo(BaseModel):
    user_id: uuid.UUID
    name: str
    role: str


class MessageOut(BaseModel):
    id: int
    conversation_id: uuid.UUID
    sender_id: uuid.UUID | None
    sender_name: str | None = None
    body: str
    kind: Literal["text", "system"]
    created_at: datetime


class ConversationSummary(BaseModel):
    id: uuid.UUID
    type: ConversationType
    status: ConversationStatus
    title: str
    booking_id: uuid.UUID | None = None
    participants: list[ParticipantInfo] = Field(default_factory=list)
    last_message: MessageOut | None = None
    last_message_at: datetime | None = None
    unread_count: int = 0
    can_reply: bool = Field(
        description="False for announcements, closed chats and read-only bookings."
    )
    notice: str | None = Field(
        default=None,
        description="Plain line shown above the thread, e.g. why contacts are hidden.",
    )


class MessagePage(BaseModel):
    items: list[MessageOut]
    next_before: int | None = Field(
        default=None,
        description="Pass as ?before= to load older messages; null when none are left.",
    )


class SendMessageRequest(BaseModel):
    body: str = Field(min_length=1, max_length=2000)


class ChatUnreadCountResponse(BaseModel):
    count: int


class ReportRequest(BaseModel):
    conversation_id: uuid.UUID
    message_id: int | None = None
    reason: str = Field(min_length=3, max_length=1000)


class ReportOut(BaseModel):
    id: uuid.UUID
    conversation_id: uuid.UUID
    message_id: int | None
    reporter_id: uuid.UUID | None
    reporter_name: str | None = None
    reported_message: str | None = None
    reason: str
    status: Literal["open", "resolved"]
    resolution: Literal["warned", "suspended", "dismissed"] | None = None
    resolution_note: str | None = None
    created_at: datetime
    resolved_at: datetime | None = None


class BlockRequest(BaseModel):
    user_id: uuid.UUID


class BlockedUser(BaseModel):
    user_id: uuid.UUID
    name: str


# ----------------------------------------------------------------------------- admin


class AdminStartConversationRequest(BaseModel):
    user_id: uuid.UUID
    body: str = Field(min_length=1, max_length=2000)


class AdminConversationStatusRequest(BaseModel):
    status: Literal["open", "resolved"]


class ResolveReportRequest(BaseModel):
    action: Literal["warn", "suspend", "dismiss"]
    note: str | None = Field(default=None, max_length=1000)


class BroadcastRequest(BaseModel):
    audience: Literal["everyone", "role", "cohort"]
    role: Literal["entrepreneur", "mentor"] | None = None
    program_id: uuid.UUID | None = None
    title: str = Field(min_length=3, max_length=200)
    body: str = Field(min_length=1, max_length=2000)


class BroadcastResponse(BaseModel):
    conversation_id: uuid.UUID
    recipients: int


class AccessLogRow(BaseModel):
    id: int
    admin_id: uuid.UUID | None
    admin_name: str | None = None
    conversation_id: uuid.UUID
    reason: str
    report_id: uuid.UUID | None = None
    created_at: datetime


# ----------------------------------------------------------------------------- account


class DataRequest(BaseModel):
    kind: Literal["delete", "export"]
    note: str | None = Field(default=None, max_length=1000)


class DataRequestResponse(BaseModel):
    conversation_id: uuid.UUID
    message: str
