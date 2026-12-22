"""Screenshot metrics, extraction metadata, and source tracking (v3 Phase 8 Tasks 108-110).

Revision ID: 0025_screenshot_metrics
Revises: 0024_shop_and_orders
Create Date: 2026-11-02 21:45:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0025_screenshot_metrics"
down_revision: str | None = "0024_shop_and_orders"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # 1. Add source, screenshot_url, and extracted_data to metrics_snapshots
    op.add_column(
        "metrics_snapshots",
        sa.Column(
            "source",
            sa.String(30),
            server_default=sa.text("'manual'"),
            nullable=False,
        ),
    )
    op.add_column(
        "metrics_snapshots",
        sa.Column(
            "screenshot_url",
            sa.String(500),
            nullable=True,
        ),
    )
    op.add_column(
        "metrics_snapshots",
        sa.Column(
            "extracted_data",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=True,
        ),
    )

    # 2. Add check constraint on source
    op.create_check_constraint(
        "chk_metrics_snapshots_source",
        "metrics_snapshots",
        "source IN ('manual', 'screenshot', 'meta_api', 'order')",
    )

    # 3. Add index on business_id and source
    op.create_index(
        "ix_metrics_snapshots_business_source",
        "metrics_snapshots",
        ["business_id", "source"],
    )


def downgrade() -> None:
    op.drop_index("ix_metrics_snapshots_business_source", table_name="metrics_snapshots")
    op.drop_constraint("chk_metrics_snapshots_source", "metrics_snapshots", type_="check")
    op.drop_column("metrics_snapshots", "extracted_data")
    op.drop_column("metrics_snapshots", "screenshot_url")
    op.drop_column("metrics_snapshots", "source")
