"""content_item_versions and the ai_post_editor flag

Revision ID: 0018_content_item_versions
Revises: 0017_cost_inputs_amount_key
Create Date: 2026-10-31 12:00:00.000000

Every accepted change to a post (AI edit, hand edit, restore) is kept as a version she can
restore, so nothing is ever overwritten silently (v3 P1.6).
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0018_content_item_versions"
down_revision: str | None = "0017_cost_inputs_amount_key"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "content_item_versions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "content_item_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("content_items.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("fields_json", postgresql.JSONB(), nullable=False),
        sa.Column("source", sa.String(length=10), nullable=False),
        sa.Column("instruction", sa.Text(), nullable=True),
        sa.Column(
            "created_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.CheckConstraint(
            "source IN ('user', 'ai', 'qa')", name="check_content_item_version_source"
        ),
    )
    op.create_index(
        "ix_content_item_versions_item_created",
        "content_item_versions",
        ["content_item_id", "created_at"],
    )
    op.execute(
        """
        INSERT INTO feature_flags (key, name, description, is_enabled)
        VALUES ('ai_post_editor', 'AI Post Editor',
                'Lets entrepreneurs ask the AI to improve a single post, with versions and undo.',
                true)
        ON CONFLICT (key) DO NOTHING
        """
    )


def downgrade() -> None:
    op.execute("DELETE FROM feature_flags WHERE key = 'ai_post_editor'")
    op.drop_index("ix_content_item_versions_item_created", table_name="content_item_versions")
    op.drop_table("content_item_versions")
