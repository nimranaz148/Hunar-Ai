"""generated_by on agent-produced records

Revision ID: 0016_generated_by
Revises: 0015_notifications_table
Create Date: 2026-10-31 09:00:00.000000

Records whether the LLM ("ai") or a rule-based fallback ("template") produced each validation
report, launch plan, content outline and post, so the UI can badge template drafts (v3 P0.3).
NULL means "produced before this column existed".
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0016_generated_by"
down_revision: str | None = "0015_notifications_table"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLES = ("validation_reports", "launch_plans", "content_calendars", "content_items")


def upgrade() -> None:
    for table in TABLES:
        op.add_column(table, sa.Column("generated_by", sa.String(length=20), nullable=True))


def downgrade() -> None:
    for table in TABLES:
        op.drop_column(table, "generated_by")
