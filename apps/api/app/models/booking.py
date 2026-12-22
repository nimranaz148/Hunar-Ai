"""Booking and PaymentSim database models (PRD §5 F-019, §10 W-005, §12.3)."""

import uuid
from datetime import datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Identity,
    Index,
    Integer,
    String,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin

if TYPE_CHECKING:
    from app.models.mentor import MentorProfile, MentorService
    from app.models.user import User


class Booking(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Mentoring session booking transaction (PRD §5 F-019, §10 W-005, §12.3)."""

    __tablename__ = "bookings"
    __table_args__ = (
        CheckConstraint(
            "status IN ('requested', 'accepted', 'declined', 'scheduled', 'completed', 'cancelled', 'reviewed')",
            name="check_booking_status",
        ),
        Index("ix_bookings_service_id", "service_id"),
        Index("ix_bookings_mentor_id", "mentor_id"),
        Index("ix_bookings_entrepreneur_id", "entrepreneur_id"),
        Index("ix_bookings_status", "status"),
    )

    service_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("mentor_services.id", ondelete="CASCADE"),
        nullable=False,
    )
    mentor_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("mentor_profiles.id", ondelete="CASCADE"),
        nullable=False,
    )
    entrepreneur_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    status: Mapped[str] = mapped_column(
        String(50),
        default="requested",
        server_default="requested",
        nullable=False,
    )
    scheduled_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    session_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    meeting_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    phone_contact: Mapped[str | None] = mapped_column(String(50), nullable=True)
    receipt_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    receipt_uploaded_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    receipt_status: Mapped[str] = mapped_column(
        String(20), default="none", server_default="none", nullable=False
    )
    receipt_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    payment_mode: Mapped[str] = mapped_column(
        String(20), default="demo", server_default="demo", nullable=False
    )
    verified_minutes: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False
    )
    delivered: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false", nullable=False
    )
    no_show: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false", nullable=False
    )
    action_items: Mapped[list[dict[str, Any]] | None] = mapped_column(JSONB, nullable=True)
    reminder_24h_sent: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false", nullable=False
    )
    reminder_15m_sent: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false", nullable=False
    )

    # Relationships
    service: Mapped["MentorService"] = relationship(
        "MentorService",
        foreign_keys=[service_id],
        lazy="joined",
    )
    mentor: Mapped["MentorProfile"] = relationship(
        "MentorProfile",
        foreign_keys=[mentor_id],
        lazy="joined",
    )
    entrepreneur: Mapped["User"] = relationship(
        "User",
        foreign_keys=[entrepreneur_id],
        lazy="joined",
    )
    payment: Mapped["PaymentSim | None"] = relationship(
        "PaymentSim",
        back_populates="booking",
        uselist=False,
        cascade="all, delete-orphan",
        lazy="joined",
    )
    review: Mapped["Review | None"] = relationship(
        "Review",
        back_populates="booking",
        uselist=False,
        cascade="all, delete-orphan",
        lazy="joined",
    )
    ledger_entries: Mapped[list["PaymentLedger"]] = relationship(
        "PaymentLedger",
        back_populates="booking",
        cascade="all, delete-orphan",
    )
    presence_logs: Mapped[list["SessionPresence"]] = relationship(
        "SessionPresence",
        back_populates="booking",
        cascade="all, delete-orphan",
    )


class PaymentSim(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Simulated escrow payment record for a mentor booking (PRD §5 F-019, §10 W-005, §12.3)."""

    __tablename__ = "payments_sim"
    __table_args__ = (
        CheckConstraint(
            "status IN ('held', 'released', 'refunded')",
            name="check_payment_sim_status",
        ),
        CheckConstraint(
            "amount_pkr > 0",
            name="check_payment_sim_amount",
        ),
        Index("ix_payments_sim_booking_id", "booking_id", unique=True),
        Index("ix_payments_sim_status", "status"),
    )

    booking_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("bookings.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    amount_pkr: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(
        String(50),
        default="held",
        server_default="held",
        nullable=False,
    )

    # Relationship
    booking: Mapped["Booking"] = relationship(
        "Booking",
        back_populates="payment",
        foreign_keys=[booking_id],
    )


class Review(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Post-session mentor review and rating by entrepreneur (PRD §5 F-041, §12.3)."""

    __tablename__ = "reviews"
    __table_args__ = (
        CheckConstraint(
            "rating >= 1 AND rating <= 5",
            name="check_review_rating",
        ),
        Index("ix_reviews_booking_id", "booking_id", unique=True),
        Index("ix_reviews_mentor_id", "mentor_id"),
        Index("ix_reviews_entrepreneur_id", "entrepreneur_id"),
    )

    booking_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("bookings.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    mentor_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("mentor_profiles.id", ondelete="CASCADE"),
        nullable=False,
    )
    entrepreneur_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    rating: Mapped[int] = mapped_column(Integer, nullable=False)
    comment: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Relationships
    booking: Mapped["Booking"] = relationship(
        "Booking",
        back_populates="review",
        foreign_keys=[booking_id],
    )
    mentor: Mapped["MentorProfile"] = relationship(
        "MentorProfile",
        foreign_keys=[mentor_id],
        lazy="joined",
    )
    entrepreneur: Mapped["User"] = relationship(
        "User",
        foreign_keys=[entrepreneur_id],
        lazy="joined",
    )


class PaymentLedger(Base):
    """Auditable payment ledger tracking charges, refunds, and payouts (Hunar v3 Phase 3)."""

    __tablename__ = "payments_ledger"
    __table_args__ = (
        CheckConstraint(
            "kind IN ('charge', 'refund', 'payout')",
            name="check_payments_ledger_kind",
        ),
        Index("ix_payments_ledger_booking_id", "booking_id"),
        Index("ix_payments_ledger_kind", "kind"),
        Index("ix_payments_ledger_status", "status"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=False), primary_key=True)
    booking_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("bookings.id", ondelete="CASCADE"),
        nullable=False,
    )
    kind: Mapped[str] = mapped_column(String(20), nullable=False)
    amount_pkr: Mapped[int] = mapped_column(Integer, nullable=False)
    fee_pkr: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    reference: Mapped[str | None] = mapped_column(String(200), nullable=True)
    status: Mapped[str] = mapped_column(String(50), nullable=False)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=datetime.now,
        server_default=func.now(),
        nullable=False,
    )

    # Relationships
    booking: Mapped["Booking"] = relationship("Booking", back_populates="ledger_entries")
    creator: Mapped["User | None"] = relationship("User", foreign_keys=[created_by], lazy="joined")


class SessionPresence(Base, UUIDPrimaryKeyMixin):
    """Presence log for live video/audio mentoring sessions (Hunar v3 Phase 4)."""

    __tablename__ = "session_presence"
    __table_args__ = (
        CheckConstraint(
            "source IN ('client', 'webhook')",
            name="check_session_presence_source",
        ),
        Index("ix_session_presence_booking_id", "booking_id"),
        Index("ix_session_presence_user_id", "user_id"),
        Index("ix_session_presence_joined_at", "joined_at"),
    )

    booking_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("bookings.id", ondelete="CASCADE"),
        nullable=False,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    joined_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=datetime.now,
        server_default=func.now(),
        nullable=False,
    )
    left_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    source: Mapped[str] = mapped_column(
        String(20),
        default="client",
        server_default="client",
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=datetime.now,
        server_default=func.now(),
        nullable=False,
    )

    # Relationships
    booking: Mapped["Booking"] = relationship("Booking", back_populates="presence_logs")
    user: Mapped["User"] = relationship("User", foreign_keys=[user_id], lazy="joined")
