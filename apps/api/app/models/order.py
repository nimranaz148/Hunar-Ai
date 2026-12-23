"""Order database model for product sales and customer verification (v3 Phase 7 Tasks 103-107)."""

import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin

if TYPE_CHECKING:
    from app.models.business import Business, Product


class Order(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Customer order recorded by an entrepreneur or confirmed by customer (v3 Phase 7)."""

    __tablename__ = "orders"
    __table_args__ = (
        Index("ix_orders_business_id", "business_id"),
        Index("ix_orders_confirm_token", "confirm_token", unique=True),
        Index("ix_orders_business_status", "business_id", "status"),
        Index("ix_orders_business_source", "business_id", "source"),
        CheckConstraint(
            "status IN ('inquiry', 'confirmed', 'delivered', 'paid', 'cancelled')",
            name="check_order_status",
        ),
        CheckConstraint(
            "source IN ('self', 'customer_confirmed')",
            name="check_order_source",
        ),
    )

    business_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("businesses.id", ondelete="CASCADE"),
        nullable=False,
    )
    product_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("products.id", ondelete="SET NULL"),
        nullable=True,
    )
    quantity: Mapped[int] = mapped_column(Integer, server_default="1", default=1, nullable=False)
    amount_pkr: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(
        String(20), server_default="inquiry", default="inquiry", nullable=False
    )
    source: Mapped[str] = mapped_column(
        String(30), server_default="self", default="self", nullable=False
    )
    customer_name: Mapped[str | None] = mapped_column(String(100), nullable=True)
    customer_phone: Mapped[str | None] = mapped_column(String(50), nullable=True)
    confirm_token: Mapped[str | None] = mapped_column(String(64), unique=True, nullable=True)
    token_expires_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    rating: Mapped[int | None] = mapped_column(Integer, nullable=True)
    feedback_text: Mapped[str | None] = mapped_column(Text, nullable=True)

    business: Mapped["Business"] = relationship("Business", lazy="select")
    product: Mapped["Product | None"] = relationship("Product", lazy="joined")
