"""pilot cohort, demo flags, feedback, client errors (v3 Phase 5)

Revision ID: 0022_pilot_feedback
Revises: 0021_session_presence
Create Date: 2026-11-02 18:00:00.000000

Phase 5 of Hunar v3:
1. Extend `programs` with `is_pilot` boolean.
2. Extend `users` and `mentor_profiles` with `is_demo` boolean.
3. Table `feedback` for session and Day-7 feedback.
4. Table `client_errors` for client-side crash/error capture.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0022_pilot_feedback"
down_revision: str | None = "0021_session_presence"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

UUID = postgresql.UUID(as_uuid=True)


def upgrade() -> None:
    # 1. Extend programs table
    op.add_column(
        "programs",
        sa.Column(
            "is_pilot",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )

    # 2. Extend users table
    op.add_column(
        "users",
        sa.Column(
            "is_demo",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )
    op.create_index("ix_users_is_demo", "users", ["is_demo"])

    # 3. Extend mentor_profiles table
    op.add_column(
        "mentor_profiles",
        sa.Column(
            "is_demo",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )
    op.create_index("ix_mentor_profiles_is_demo", "mentor_profiles", ["is_demo"])

    # 4. Create feedback table
    op.create_table(
        "feedback",
        sa.Column(
            "id",
            UUID,
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column(
            "user_id",
            UUID,
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "booking_id",
            UUID,
            sa.ForeignKey("bookings.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "context",
            sa.String(length=50),
            nullable=False,
        ),
        sa.Column(
            "rating",
            sa.Integer(),
            nullable=True,
        ),
        sa.Column(
            "text",
            sa.Text(),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.CheckConstraint("rating >= 1 AND rating <= 5", name="check_feedback_rating"),
    )
    op.create_index("ix_feedback_user_id", "feedback", ["user_id"])
    op.create_index("ix_feedback_booking_id", "feedback", ["booking_id"])
    op.create_index("ix_feedback_context", "feedback", ["context"])

    # 5. Create client_errors table
    op.create_table(
        "client_errors",
        sa.Column(
            "id",
            UUID,
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column(
            "user_id",
            UUID,
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "message",
            sa.Text(),
            nullable=False,
        ),
        sa.Column(
            "stack",
            sa.Text(),
            nullable=True,
        ),
        sa.Column(
            "url",
            sa.String(length=500),
            nullable=False,
        ),
        sa.Column(
            "user_agent",
            sa.String(length=500),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_client_errors_user_id", "client_errors", ["user_id"])
    op.create_index("ix_client_errors_created_at", "client_errors", ["created_at"])


def downgrade() -> None:
    op.drop_table("client_errors")
    op.drop_table("feedback")
    op.drop_index("ix_mentor_profiles_is_demo", table_name="mentor_profiles")
    op.drop_column("mentor_profiles", "is_demo")
    op.drop_index("ix_users_is_demo", table_name="users")
    op.drop_column("users", "is_demo")
    op.drop_column("programs", "is_pilot")
