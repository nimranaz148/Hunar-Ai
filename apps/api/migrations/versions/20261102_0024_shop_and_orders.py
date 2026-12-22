"""Shop pages, product photos, orders, and customer confirmation (v3 Phase 7 Tasks 103-107).

Revision ID: 0024_shop_and_orders
Revises: 0023_track_record_tiers
Create Date: 2026-11-02 21:05:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0024_shop_and_orders"
down_revision: str | None = "0023_track_record_tiers"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # 1. Add shop fields to businesses table
    op.add_column("businesses", sa.Column("slug", sa.String(100), nullable=True))
    op.add_column("businesses", sa.Column("whatsapp_phone", sa.String(50), nullable=True))
    op.add_column(
        "businesses",
        sa.Column(
            "show_whatsapp_phone",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )
    op.add_column(
        "businesses",
        sa.Column(
            "shop_opt_in_search",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )
    op.add_column("businesses", sa.Column("tagline", sa.String(255), nullable=True))
    op.create_index("ix_businesses_slug", "businesses", ["slug"], unique=True)

    # 2. Add image_url to products table
    op.add_column("products", sa.Column("image_url", sa.Text(), nullable=True))

    # 3. Create orders table
    op.create_table(
        "orders",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "business_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("businesses.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "product_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("products.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("quantity", sa.Integer(), server_default="1", nullable=False),
        sa.Column("amount_pkr", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(20), server_default="inquiry", nullable=False),
        sa.Column("source", sa.String(30), server_default="self", nullable=False),
        sa.Column("customer_name", sa.String(100), nullable=True),
        sa.Column("customer_phone", sa.String(50), nullable=True),
        sa.Column("confirm_token", sa.String(64), nullable=True, unique=True),
        sa.Column("token_expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("confirmed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("rating", sa.Integer(), nullable=True),
        sa.Column("feedback_text", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True),
    )

    op.create_index("ix_orders_business_id", "orders", ["business_id"])
    op.create_index("ix_orders_confirm_token", "orders", ["confirm_token"], unique=True)
    op.create_index("ix_orders_business_status", "orders", ["business_id", "status"])
    op.create_index("ix_orders_business_source", "orders", ["business_id", "source"])


def downgrade() -> None:
    op.drop_table("orders")
    op.drop_column("products", "image_url")
    op.drop_index("ix_businesses_slug", table_name="businesses")
    op.drop_column("businesses", "tagline")
    op.drop_column("businesses", "shop_opt_in_search")
    op.drop_column("businesses", "show_whatsapp_phone")
    op.drop_column("businesses", "whatsapp_phone")
    op.drop_column("businesses", "slug")
