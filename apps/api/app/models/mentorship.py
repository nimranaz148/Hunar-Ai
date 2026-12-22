"""Mentorship relationship database model (PRD v3 Phase 9 Task 116)."""

import uuid
from datetime import UTC, datetime
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, Integer, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin

if TYPE_CHECKING:
    from app.models.mentor import MentorProfile
    from app.models.user import User


class Mentorship(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Mentorship relationship tracking goals, progression, and engagement health (PRD v3 P9.C)."""

    __tablename__ = "mentorships"
    __table_args__ = (
        CheckConstraint(
            "status IN ('active', 'completed', 'paused', 'cancelled')",
            name="chk_mentorships_status",
        ),
        CheckConstraint(
            "health_signal IN ('healthy', 'needs_attention', 'at_risk')",
            name="chk_mentorships_health_signal",
        ),
        Index("ix_mentorships_mentor_mentee", "mentor_id", "mentee_id", unique=True),
        Index("ix_mentorships_mentee_id", "mentee_id"),
        Index("ix_mentorships_mentor_id", "mentor_id"),
    )

    mentor_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("mentor_profiles.id", ondelete="CASCADE"),
        nullable=False,
    )
    mentee_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )

    goal: Mapped[str | None] = mapped_column(String(500), nullable=True)
    status: Mapped[str] = mapped_column(
        String(30), default="active", server_default="active", nullable=False
    )
    health_signal: Mapped[str] = mapped_column(
        String(30), default="healthy", server_default="healthy", nullable=False
    )

    days_since_contact: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False
    )
    missed_sessions_count: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False
    )
    action_items_completed_count: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False
    )

    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        server_default="now()",
        nullable=False,
    )
    last_contact_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    # Relationships
    mentor: Mapped["MentorProfile"] = relationship("MentorProfile", lazy="selectin")
    mentee: Mapped["User"] = relationship("User", lazy="selectin")
