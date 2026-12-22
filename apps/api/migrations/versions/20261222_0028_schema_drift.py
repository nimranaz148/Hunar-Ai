"""Bring v3 tables in line with the shared model conventions.

The v3 migrations created these UUID primary keys without the gen_random_uuid() default that
UUIDPrimaryKeyMixin declares, and gave mentor_verification_checks.updated_at a NOT NULL
now() default that TimestampMixin does not have. `alembic check` reported the drift, but the
verify lane did not fail on it.

Revision ID: 0028_schema_drift
Revises: 0027_transparency
Create Date: 2026-12-22 00:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0028_schema_drift"
down_revision: str | None = "0027_transparency"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

UUID_PK_TABLES = (
    "content_item_versions",
    "conversations",
    "founder_stats",
    "mentor_stats",
    "mentor_verification_checks",
    "mentorships",
    "orders",
    "reports",
)


def upgrade() -> None:
    for table in UUID_PK_TABLES:
        op.alter_column(table, "id", server_default=sa.text("gen_random_uuid()"))
    op.alter_column(
        "mentor_verification_checks",
        "updated_at",
        existing_type=sa.DateTime(timezone=True),
        nullable=True,
        server_default=None,
    )


def downgrade() -> None:
    op.alter_column(
        "mentor_verification_checks",
        "updated_at",
        existing_type=sa.DateTime(timezone=True),
        nullable=False,
        server_default=sa.text("now()"),
    )
    for table in UUID_PK_TABLES:
        op.alter_column(table, "id", server_default=None)
