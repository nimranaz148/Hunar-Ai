"""MentorProfile and MentorService database models (PRD §5 F-018, F-021, F-022, §12.3)."""

import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import ARRAY, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin

if TYPE_CHECKING:
    from app.models.user import User


class MentorProfile(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Mentor professional profile linked to user account (PRD §5 F-021, §12.3)."""

    __tablename__ = "mentor_profiles"
    __table_args__ = (
        CheckConstraint(
            "status IN ('pending', 'active', 'declined')",
            name="check_mentor_profile_status",
        ),
        Index("ix_mentor_profiles_user_id", "user_id", unique=True),
        Index("ix_mentor_profiles_status", "status"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    niches: Mapped[list[str]] = mapped_column(
        ARRAY(String(50)),
        nullable=False,
        default=list,
        server_default="{}",
    )
    languages: Mapped[list[str]] = mapped_column(
        ARRAY(String(20)),
        nullable=False,
        default=list,
        server_default="{}",
    )
    city: Mapped[str] = mapped_column(String(100), nullable=False)
    bio: Mapped[str] = mapped_column(Text, nullable=False)
    avatar_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    years_of_experience: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False
    )
    outcome_statement: Mapped[str | None] = mapped_column(Text, nullable=True)
    intro_video_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    portfolio_links: Mapped[list[str]] = mapped_column(
        ARRAY(String(500)),
        nullable=False,
        default=list,
        server_default="{}",
    )
    rating: Mapped[float] = mapped_column(Float, default=0.0, server_default="0.0", nullable=False)
    review_count: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False
    )
    status: Mapped[str] = mapped_column(String(50), server_default="active", nullable=False)
    is_demo: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default="false",
        nullable=False,
        index=True,
    )

    # Relationships
    user: Mapped["User"] = relationship("User", foreign_keys=[user_id], lazy="joined")
    services: Mapped[list["MentorService"]] = relationship(
        "MentorService",
        back_populates="mentor",
        cascade="all, delete-orphan",
    )
    availability_slots: Mapped[list["MentorAvailability"]] = relationship(
        "MentorAvailability",
        back_populates="mentor",
        cascade="all, delete-orphan",
    )
    verification_checks: Mapped[list["MentorVerificationCheck"]] = relationship(
        "MentorVerificationCheck",
        back_populates="mentor",
        cascade="all, delete-orphan",
    )


class MentorService(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Specific coaching/mentoring service offered by an active mentor (PRD §5 F-022, §12.3)."""

    __tablename__ = "mentor_services"
    __table_args__ = (
        CheckConstraint(
            "type IN ('session', 'review', 'done_with_you', 'package')",
            name="check_mentor_service_type",
        ),
        CheckConstraint(
            "price_pkr > 0",
            name="check_mentor_service_price",
        ),
        CheckConstraint(
            "duration_min >= 15 AND duration_min <= 180",
            name="check_mentor_service_duration",
        ),
        Index("ix_mentor_services_mentor_id", "mentor_id"),
        Index("ix_mentor_services_niche", "niche"),
        Index("ix_mentor_services_type", "type"),
        Index("ix_mentor_services_active", "active"),
    )

    mentor_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("mentor_profiles.id", ondelete="CASCADE"),
        nullable=False,
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    niche: Mapped[str] = mapped_column(String(50), nullable=False)
    type: Mapped[str] = mapped_column(String(50), nullable=False)
    price_pkr: Mapped[int] = mapped_column(Integer, nullable=False)
    duration_min: Mapped[int] = mapped_column(
        Integer, default=60, server_default="60", nullable=False
    )
    active: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default="true", nullable=False
    )

    # Relationships
    mentor: Mapped["MentorProfile"] = relationship(
        "MentorProfile", back_populates="services", lazy="joined"
    )


class MentorAvailability(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Weekly recurring availability slot for a mentor (PRD §5 F-023, §12.3)."""

    __tablename__ = "mentor_availability"
    __table_args__ = (
        CheckConstraint(
            "weekday >= 0 AND weekday <= 6",
            name="check_mentor_availability_weekday",
        ),
        Index("ix_mentor_availability_mentor_id", "mentor_id"),
        Index("ix_mentor_availability_weekday", "weekday"),
    )

    mentor_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("mentor_profiles.id", ondelete="CASCADE"),
        nullable=False,
    )
    weekday: Mapped[int] = mapped_column(Integer, nullable=False)  # 0=Monday .. 6=Sunday
    start_time: Mapped[str] = mapped_column(String(5), nullable=False)  # HH:MM
    end_time: Mapped[str] = mapped_column(String(5), nullable=False)  # HH:MM
    is_available: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default="true", nullable=False
    )

    # Relationships
    mentor: Mapped["MentorProfile"] = relationship(
        "MentorProfile", back_populates="availability_slots", lazy="joined"
    )


class MentorVerificationCheck(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Structured verification check for a mentor (PRD §5, Hunar v3 Phase 3)."""

    __tablename__ = "mentor_verification_checks"
    __table_args__ = (
        CheckConstraint(
            "status IN ('pending', 'passed', 'failed')",
            name="check_mentor_verification_check_status",
        ),
        UniqueConstraint("mentor_id", "check_key", name="uq_mentor_check_key"),
        Index("ix_mentor_verification_checks_mentor_id", "mentor_id"),
        Index("ix_mentor_verification_checks_check_key", "check_key"),
        Index("ix_mentor_verification_checks_status", "status"),
    )

    mentor_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("mentor_profiles.id", ondelete="CASCADE"),
        nullable=False,
    )
    check_key: Mapped[str] = mapped_column(String(50), nullable=False)
    status: Mapped[str] = mapped_column(
        String(20), default="pending", server_default="pending", nullable=False
    )
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    checked_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    checked_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    # Relationships
    mentor: Mapped["MentorProfile"] = relationship(
        "MentorProfile", back_populates="verification_checks"
    )
    checker: Mapped["User | None"] = relationship("User", foreign_keys=[checked_by], lazy="joined")
