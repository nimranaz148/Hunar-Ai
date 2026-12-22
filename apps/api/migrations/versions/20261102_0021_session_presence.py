"""session presence, verified minutes, reminders, action items (v3 Phase 4)

Revision ID: 0021_session_presence
Revises: 0020_verification_payments
Create Date: 2026-11-02 12:00:00.000000

Phase 4 of Hunar v3:
1. Table `session_presence` for tracking live room join/leave events.
2. Extend `bookings` table with:
   - verified_minutes (total overlapping attendance time)
   - delivered (true when verified_minutes >= 50% booked duration)
   - no_show (true when session expired without delivery)
   - action_items (post-session tasks extracted by SessionSummaryAgent)
   - reminder_24h_sent and reminder_15m_sent (notification dispatch flags)
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0021_session_presence"
down_revision: str | None = "0020_verification_payments"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

UUID = postgresql.UUID(as_uuid=True)


def upgrade() -> None:
    # 1. Extend bookings table
    op.add_column(
        "bookings",
        sa.Column(
            "verified_minutes",
            sa.Integer(),
            server_default="0",
            nullable=False,
        ),
    )
    op.add_column(
        "bookings",
        sa.Column(
            "delivered",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )
    op.add_column(
        "bookings",
        sa.Column(
            "no_show",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )
    op.add_column(
        "bookings",
        sa.Column(
            "action_items",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=True,
        ),
    )
    op.add_column(
        "bookings",
        sa.Column(
            "reminder_24h_sent",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )
    op.add_column(
        "bookings",
        sa.Column(
            "reminder_15m_sent",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )

    # 2. Create session_presence table
    op.create_table(
        "session_presence",
        sa.Column(
            "id",
            UUID,
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "booking_id",
            UUID,
            sa.ForeignKey("bookings.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "user_id",
            UUID,
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "joined_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "left_at",
            sa.DateTime(timezone=True),
            nullable=True,
        ),
        sa.Column(
            "source",
            sa.String(length=20),
            server_default="client",
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "source IN ('client', 'webhook')",
            name="check_session_presence_source",
        ),
    )
    op.create_index(
        "ix_session_presence_booking_id",
        "session_presence",
        ["booking_id"],
    )
    op.create_index(
        "ix_session_presence_user_id",
        "session_presence",
        ["user_id"],
    )
    op.create_index(
        "ix_session_presence_joined_at",
        "session_presence",
        ["joined_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_session_presence_joined_at", table_name="session_presence")
    op.drop_index("ix_session_presence_user_id", table_name="session_presence")
    op.drop_index("ix_session_presence_booking_id", table_name="session_presence")
    op.drop_table("session_presence")

    op.drop_column("bookings", "reminder_15m_sent")
    op.drop_column("bookings", "reminder_24h_sent")
    op.drop_column("bookings", "action_items")
    op.drop_column("bookings", "no_show")
    op.drop_column("bookings", "delivered")
    op.drop_column("bookings", "verified_minutes")
