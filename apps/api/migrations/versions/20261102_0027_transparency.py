"""Validation transparency and critic agent additions (v3 Phase 9 Task 112).

Revision ID: 0027_transparency
Revises: 0026_mentorships
Create Date: 2026-11-02 22:10:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0027_transparency"
down_revision: str | None = "0026_mentorships"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "validation_reports",
        sa.Column(
            "what_we_could_not_verify",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
    )
    op.add_column(
        "validation_reports",
        sa.Column(
            "sources_consulted",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
    )
    op.add_column(
        "validation_reports",
        sa.Column(
            "confidence_explanation",
            sa.Text(),
            server_default=sa.text("''"),
            nullable=False,
        ),
    )
    op.add_column(
        "validation_reports",
        sa.Column(
            "critic_objections",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
    )
    op.add_column(
        "validation_reports",
        sa.Column(
            "critic_verdict_changed",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )


def downgrade() -> None:
    op.drop_column("validation_reports", "critic_verdict_changed")
    op.drop_column("validation_reports", "critic_objections")
    op.drop_column("validation_reports", "confidence_explanation")
    op.drop_column("validation_reports", "sources_consulted")
    op.drop_column("validation_reports", "what_we_could_not_verify")
