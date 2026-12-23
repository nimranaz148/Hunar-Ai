"""chat: conversations, messages, blocks, reports, admin access log, chat flag

Revision ID: 0019_chat
Revises: 0018_content_item_versions
Create Date: 2026-10-31 15:00:00.000000

One in-house messaging system for booking chats, support chats and announcements (v3 P2,
ADR 0003). The API owns every message so authorization, blocking, reporting and audited admin
review are enforced in one place.
"""

from collections.abc import Sequence
from typing import Any

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0019_chat"
down_revision: str | None = "0018_content_item_versions"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

UUID = postgresql.UUID(as_uuid=True)


def _now() -> sa.Column[Any]:
    return sa.Column(
        "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
    )


def upgrade() -> None:
    op.create_table(
        "conversations",
        sa.Column("id", UUID, primary_key=True, nullable=False),
        sa.Column("type", sa.String(length=20), nullable=False),
        sa.Column(
            "booking_id",
            UUID,
            sa.ForeignKey("bookings.id", ondelete="CASCADE"),
            nullable=True,
            unique=True,
        ),
        sa.Column("status", sa.String(length=20), server_default="open", nullable=False),
        sa.Column("title", sa.String(length=200), nullable=True),
        sa.Column(
            "created_by", UUID, sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True
        ),
        sa.Column("last_message_at", sa.DateTime(timezone=True), nullable=True),
        _now(),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "type IN ('booking', 'support', 'announcement')", name="check_conversation_type"
        ),
        sa.CheckConstraint(
            "status IN ('open', 'resolved', 'closed')", name="check_conversation_status"
        ),
    )
    op.create_index("ix_conversations_type_status", "conversations", ["type", "status"])

    op.create_table(
        "messages",
        sa.Column("id", sa.BigInteger(), autoincrement=True, primary_key=True, nullable=False),
        sa.Column(
            "conversation_id",
            UUID,
            sa.ForeignKey("conversations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "sender_id", UUID, sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True
        ),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("kind", sa.String(length=10), server_default="text", nullable=False),
        _now(),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("kind IN ('text', 'system')", name="check_message_kind"),
    )
    op.create_index("ix_messages_conversation_id_id", "messages", ["conversation_id", "id"])
    op.create_index("ix_messages_sender_created", "messages", ["sender_id", "created_at"])

    op.create_table(
        "conversation_participants",
        sa.Column(
            "conversation_id",
            UUID,
            sa.ForeignKey("conversations.id", ondelete="CASCADE"),
            primary_key=True,
            nullable=False,
        ),
        sa.Column(
            "user_id",
            UUID,
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            primary_key=True,
            nullable=False,
        ),
        sa.Column("last_read_message_id", sa.BigInteger(), nullable=True),
        sa.Column("muted", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("last_notified_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index(
        "ix_conversation_participants_user_id", "conversation_participants", ["user_id"]
    )

    op.create_table(
        "blocks",
        sa.Column(
            "blocker_id",
            UUID,
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            primary_key=True,
            nullable=False,
        ),
        sa.Column(
            "blocked_id",
            UUID,
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            primary_key=True,
            nullable=False,
        ),
        _now(),
    )

    op.create_table(
        "reports",
        sa.Column("id", UUID, primary_key=True, nullable=False),
        sa.Column(
            "reporter_id", UUID, sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True
        ),
        sa.Column(
            "conversation_id",
            UUID,
            sa.ForeignKey("conversations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "message_id",
            sa.BigInteger(),
            sa.ForeignKey("messages.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.Column("status", sa.String(length=20), server_default="open", nullable=False),
        sa.Column("resolution", sa.String(length=20), nullable=True),
        sa.Column("resolution_note", sa.Text(), nullable=True),
        sa.Column(
            "resolved_by", UUID, sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True
        ),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        _now(),
        sa.CheckConstraint("status IN ('open', 'resolved')", name="check_report_status"),
        sa.CheckConstraint(
            "resolution IS NULL OR resolution IN ('warned', 'suspended', 'dismissed')",
            name="check_report_resolution",
        ),
    )
    op.create_index("ix_reports_status_created", "reports", ["status", "created_at"])

    op.create_table(
        "admin_chat_access_log",
        sa.Column("id", sa.BigInteger(), autoincrement=True, primary_key=True, nullable=False),
        sa.Column("admin_id", UUID, sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column(
            "conversation_id",
            UUID,
            sa.ForeignKey("conversations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.Column(
            "report_id", UUID, sa.ForeignKey("reports.id", ondelete="SET NULL"), nullable=True
        ),
        _now(),
    )
    op.create_index(
        "ix_admin_chat_access_log_conversation", "admin_chat_access_log", ["conversation_id"]
    )

    op.execute(
        """
        INSERT INTO feature_flags (key, name, description, is_enabled)
        VALUES ('chat', 'Messages',
                'In-app messages: booking chats, support chats and admin announcements.', true)
        ON CONFLICT (key) DO NOTHING
        """
    )


def downgrade() -> None:
    op.execute("DELETE FROM feature_flags WHERE key = 'chat'")
    op.drop_index("ix_admin_chat_access_log_conversation", table_name="admin_chat_access_log")
    op.drop_table("admin_chat_access_log")
    op.drop_index("ix_reports_status_created", table_name="reports")
    op.drop_table("reports")
    op.drop_table("blocks")
    op.drop_index("ix_conversation_participants_user_id", table_name="conversation_participants")
    op.drop_table("conversation_participants")
    op.drop_index("ix_messages_sender_created", table_name="messages")
    op.drop_index("ix_messages_conversation_id_id", table_name="messages")
    op.drop_table("messages")
    op.drop_index("ix_conversations_type_status", table_name="conversations")
    op.drop_table("conversations")
