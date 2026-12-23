"""Track record and tiers tables: mentor_stats and founder_stats (v3 Phase 6 Tasks 100-102).

Revision ID: 0023_track_record_tiers
Revises: 0022_pilot_feedback
Create Date: 2026-11-02 18:05:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0023_track_record_tiers"
down_revision: str | None = "0022_pilot_feedback"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # 1. mentor_stats table
    op.create_table(
        "mentor_stats",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "mentor_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("mentor_profiles.id", ondelete="CASCADE"),
            nullable=False,
            unique=True,
        ),
        sa.Column("sessions_completed", sa.Integer(), server_default="0", nullable=False),
        sa.Column("total_verified_minutes", sa.Integer(), server_default="0", nullable=False),
        sa.Column("unique_mentees_helped", sa.Integer(), server_default="0", nullable=False),
        sa.Column("repeat_mentee_rate", sa.Float(), server_default="0.0", nullable=False),
        sa.Column("rating", sa.Float(), server_default="0.0", nullable=False),
        sa.Column("review_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("response_time_minutes", sa.Integer(), server_default="0", nullable=False),
        sa.Column("on_time_rate", sa.Float(), server_default="1.0", nullable=False),
        sa.Column("no_show_rate", sa.Float(), server_default="0.0", nullable=False),
        sa.Column("cancel_rate", sa.Float(), server_default="0.0", nullable=False),
        sa.Column("tier", sa.String(50), server_default="none", nullable=False),
        sa.Column("tier_override", sa.String(50), nullable=True),
        sa.Column("tier_override_reason", sa.Text(), nullable=True),
        sa.Column("suspicious_flag", sa.Boolean(), server_default="false", nullable=False),
        sa.Column(
            "suspicious_reasons",
            postgresql.ARRAY(sa.String(200)),
            server_default="{}",
            nullable=False,
        ),
        sa.Column(
            "calculated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index("ix_mentor_stats_mentor_id", "mentor_stats", ["mentor_id"], unique=True)
    op.create_index("ix_mentor_stats_tier", "mentor_stats", ["tier"])
    op.create_index("ix_mentor_stats_suspicious_flag", "mentor_stats", ["suspicious_flag"])

    # 2. founder_stats table
    op.create_table(
        "founder_stats",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "entrepreneur_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
            unique=True,
        ),
        sa.Column("plan_approved", sa.Boolean(), server_default="false", nullable=False),
        sa.Column("posts_published", sa.Integer(), server_default="0", nullable=False),
        sa.Column("active_day_streak", sa.Integer(), server_default="0", nullable=False),
        sa.Column("sessions_attended", sa.Integer(), server_default="0", nullable=False),
        sa.Column("verified_session_minutes", sa.Integer(), server_default="0", nullable=False),
        sa.Column("confirmed_orders_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("share_with_mentor", sa.Boolean(), server_default="true", nullable=False),
        sa.Column(
            "calculated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index(
        "ix_founder_stats_entrepreneur_id", "founder_stats", ["entrepreneur_id"], unique=True
    )


def downgrade() -> None:
    op.drop_index("ix_founder_stats_entrepreneur_id", table_name="founder_stats")
    op.drop_table("founder_stats")
    op.drop_index("ix_mentor_stats_suspicious_flag", table_name="mentor_stats")
    op.drop_index("ix_mentor_stats_tier", table_name="mentor_stats")
    op.drop_index("ix_mentor_stats_mentor_id", table_name="mentor_stats")
    op.drop_table("mentor_stats")
