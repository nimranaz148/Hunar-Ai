"""Mentorships relationship record and health signals (v3 Phase 9 Task 116).

Revision ID: 0026_mentorships
Revises: 0025_screenshot_metrics
Create Date: 2026-11-02 22:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0026_mentorships"
down_revision: str | None = "0025_screenshot_metrics"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "mentorships",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "mentor_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("mentor_profiles.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "mentee_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("goal", sa.String(500), nullable=True),
        sa.Column(
            "status",
            sa.String(30),
            server_default=sa.text("'active'"),
            nullable=False,
        ),
        sa.Column(
            "health_signal",
            sa.String(30),
            server_default=sa.text("'healthy'"),
            nullable=False,
        ),
        sa.Column(
            "days_since_contact",
            sa.Integer(),
            server_default=sa.text("0"),
            nullable=False,
        ),
        sa.Column(
            "missed_sessions_count",
            sa.Integer(),
            server_default=sa.text("0"),
            nullable=False,
        ),
        sa.Column(
            "action_items_completed_count",
            sa.Integer(),
            server_default=sa.text("0"),
            nullable=False,
        ),
        sa.Column(
            "started_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "last_contact_at",
            sa.DateTime(timezone=True),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=True,
        ),
        sa.CheckConstraint(
            "status IN ('active', 'completed', 'paused', 'cancelled')",
            name="chk_mentorships_status",
        ),
        sa.CheckConstraint(
            "health_signal IN ('healthy', 'needs_attention', 'at_risk')",
            name="chk_mentorships_health_signal",
        ),
    )
    op.create_index(
        "ix_mentorships_mentor_mentee",
        "mentorships",
        ["mentor_id", "mentee_id"],
        unique=True,
    )
    op.create_index(
        "ix_mentorships_mentee_id",
        "mentorships",
        ["mentee_id"],
    )
    op.create_index(
        "ix_mentorships_mentor_id",
        "mentorships",
        ["mentor_id"],
    )


def downgrade() -> None:
    op.drop_index("ix_mentorships_mentor_id", table_name="mentorships")
    op.drop_index("ix_mentorships_mentee_id", table_name="mentorships")
    op.drop_index("ix_mentorships_mentor_mentee", table_name="mentorships")
    op.drop_table("mentorships")
