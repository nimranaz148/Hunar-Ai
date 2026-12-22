"""Track record and stats models: MentorStats and FounderStats (v3 Phase 6 Tasks 100-102)."""

import uuid
from datetime import UTC, datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import ARRAY, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, UUIDPrimaryKeyMixin

if TYPE_CHECKING:
    from app.models.mentor import MentorProfile
    from app.models.user import User


class MentorStats(Base, UUIDPrimaryKeyMixin):
    """Server-computed track record and tier stats for mentors (v3 Phase 6 Task 100, 101)."""

    __tablename__ = "mentor_stats"
    __table_args__ = (
        Index("ix_mentor_stats_mentor_id", "mentor_id", unique=True),
        Index("ix_mentor_stats_tier", "tier"),
        Index("ix_mentor_stats_suspicious_flag", "suspicious_flag"),
    )

    mentor_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("mentor_profiles.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    sessions_completed: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False
    )
    total_verified_minutes: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False
    )
    unique_mentees_helped: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False
    )
    repeat_mentee_rate: Mapped[float] = mapped_column(
        Float, default=0.0, server_default="0.0", nullable=False
    )
    rating: Mapped[float] = mapped_column(Float, default=0.0, server_default="0.0", nullable=False)
    review_count: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False
    )
    response_time_minutes: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False
    )
    on_time_rate: Mapped[float] = mapped_column(
        Float, default=1.0, server_default="1.0", nullable=False
    )
    no_show_rate: Mapped[float] = mapped_column(
        Float, default=0.0, server_default="0.0", nullable=False
    )
    cancel_rate: Mapped[float] = mapped_column(
        Float, default=0.0, server_default="0.0", nullable=False
    )
    tier: Mapped[str] = mapped_column(
        String(50), default="none", server_default="none", nullable=False
    )
    tier_override: Mapped[str | None] = mapped_column(String(50), nullable=True)
    tier_override_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    suspicious_flag: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false", nullable=False
    )
    suspicious_reasons: Mapped[list[str]] = mapped_column(
        ARRAY(String(200)),
        default=list,
        server_default="{}",
        nullable=False,
    )
    calculated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        server_default=func.now(),
        nullable=False,
    )

    # Relationship
    mentor: Mapped["MentorProfile"] = relationship("MentorProfile", foreign_keys=[mentor_id])


class FounderStats(Base, UUIDPrimaryKeyMixin):
    """Server-computed founder record for entrepreneurs (v3 Phase 6 Task 100)."""

    __tablename__ = "founder_stats"
    __table_args__ = (Index("ix_founder_stats_entrepreneur_id", "entrepreneur_id", unique=True),)

    entrepreneur_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    plan_approved: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false", nullable=False
    )
    posts_published: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False
    )
    active_day_streak: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False
    )
    sessions_attended: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False
    )
    verified_session_minutes: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False
    )
    confirmed_orders_count: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False
    )
    share_with_mentor: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default="true", nullable=False
    )
    calculated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        server_default=func.now(),
        nullable=False,
    )

    # Relationship
    entrepreneur: Mapped["User"] = relationship("User", foreign_keys=[entrepreneur_id])
