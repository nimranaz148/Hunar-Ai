"""Feedback and ClientError database models for pilot instrumentation (v3 Phase 5)."""

import uuid
from datetime import UTC, datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, UUIDPrimaryKeyMixin

if TYPE_CHECKING:
    from app.models.booking import Booking
    from app.models.user import User


class Feedback(Base, UUIDPrimaryKeyMixin):
    """Post-session and Day-7 feedback from pilot participants (v3 Phase 5 Task 97)."""

    __tablename__ = "feedback"
    __table_args__ = (
        CheckConstraint("rating >= 1 AND rating <= 5", name="check_feedback_rating"),
        Index("ix_feedback_user_id", "user_id"),
        Index("ix_feedback_booking_id", "booking_id"),
        Index("ix_feedback_context", "context"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    booking_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("bookings.id", ondelete="SET NULL"),
        nullable=True,
    )
    context: Mapped[str] = mapped_column(
        String(50), nullable=False
    )  # "session", "day_7", "general"
    rating: Mapped[int | None] = mapped_column(Integer, nullable=True)  # 1 to 5
    text: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        server_default=func.now(),
        nullable=False,
    )

    # Relationships
    user: Mapped["User"] = relationship("User", foreign_keys=[user_id])
    booking: Mapped["Booking | None"] = relationship("Booking", foreign_keys=[booking_id])


class ClientError(Base, UUIDPrimaryKeyMixin):
    """Client-side application errors captured during pilot usage (v3 Phase 5 Task 98)."""

    __tablename__ = "client_errors"
    __table_args__ = (
        Index("ix_client_errors_user_id", "user_id"),
        Index("ix_client_errors_created_at", "created_at"),
    )

    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    message: Mapped[str] = mapped_column(Text, nullable=False)
    stack: Mapped[str | None] = mapped_column(Text, nullable=True)
    url: Mapped[str] = mapped_column(String(500), nullable=False)
    user_agent: Mapped[str | None] = mapped_column(String(500), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        server_default=func.now(),
        nullable=False,
    )

    # Relationships
    user: Mapped["User | None"] = relationship("User", foreign_keys=[user_id])
