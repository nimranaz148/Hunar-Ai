"""mentor verification checklist, manual payments ledger, meeting fallback (v3 Phase 3)

Revision ID: 0020_verification_payments
Revises: 0019_chat
Create Date: 2026-11-01 20:00:00.000000

Phase 3 of Hunar v3:
1. Structured mentor profile fields (years_of_experience, outcome_statement, intro_video_url, portfolio_links)
2. Table `mentor_verification_checks` with keys: email_verified, identity_checked, experience_reviewed,
   intro_video_reviewed, trial_session_passed.
3. Extended `bookings` with meeting fallback (meeting_url, phone_contact) and manual payment receipts
   (receipt_url, receipt_uploaded_at, receipt_status, receipt_note, payment_mode).
4. Table `payments_ledger` (kind: charge, refund, payout; amount_pkr, fee_pkr, reference, status).
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0020_verification_payments"
down_revision: str | None = "0019_chat"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

UUID = postgresql.UUID(as_uuid=True)


def upgrade() -> None:
    # 1. Extend mentor_profiles
    op.add_column(
        "mentor_profiles",
        sa.Column(
            "years_of_experience",
            sa.Integer(),
            server_default="0",
            nullable=False,
        ),
    )
    op.add_column(
        "mentor_profiles",
        sa.Column("outcome_statement", sa.Text(), nullable=True),
    )
    op.add_column(
        "mentor_profiles",
        sa.Column("intro_video_url", sa.String(length=500), nullable=True),
    )
    op.add_column(
        "mentor_profiles",
        sa.Column(
            "portfolio_links",
            postgresql.ARRAY(sa.String(length=500)),
            server_default="{}",
            nullable=False,
        ),
    )

    # 2. Create mentor_verification_checks table
    op.create_table(
        "mentor_verification_checks",
        sa.Column("id", UUID, primary_key=True),
        sa.Column(
            "mentor_id",
            UUID,
            sa.ForeignKey("mentor_profiles.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("check_key", sa.String(length=50), nullable=False),
        sa.Column("status", sa.String(length=20), server_default="pending", nullable=False),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column(
            "checked_by",
            UUID,
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("checked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.CheckConstraint(
            "status IN ('pending', 'passed', 'failed')",
            name="check_mentor_verification_check_status",
        ),
        sa.UniqueConstraint("mentor_id", "check_key", name="uq_mentor_check_key"),
    )
    op.create_index(
        "ix_mentor_verification_checks_mentor_id",
        "mentor_verification_checks",
        ["mentor_id"],
    )
    op.create_index(
        "ix_mentor_verification_checks_check_key",
        "mentor_verification_checks",
        ["check_key"],
    )
    op.create_index(
        "ix_mentor_verification_checks_status",
        "mentor_verification_checks",
        ["status"],
    )

    # 3. Extend bookings with meeting-link fallback and manual payments receipt
    op.add_column(
        "bookings",
        sa.Column("meeting_url", sa.String(length=500), nullable=True),
    )
    op.add_column(
        "bookings",
        sa.Column("phone_contact", sa.String(length=50), nullable=True),
    )
    op.add_column(
        "bookings",
        sa.Column("receipt_url", sa.String(length=500), nullable=True),
    )
    op.add_column(
        "bookings",
        sa.Column("receipt_uploaded_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "bookings",
        sa.Column("receipt_status", sa.String(length=20), server_default="none", nullable=False),
    )
    op.add_column(
        "bookings",
        sa.Column("receipt_note", sa.Text(), nullable=True),
    )
    op.add_column(
        "bookings",
        sa.Column("payment_mode", sa.String(length=20), server_default="demo", nullable=False),
    )

    # 4. Create payments_ledger table
    op.create_table(
        "payments_ledger",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=False), primary_key=True),
        sa.Column(
            "booking_id",
            UUID,
            sa.ForeignKey("bookings.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("kind", sa.String(length=20), nullable=False),
        sa.Column("amount_pkr", sa.Integer(), nullable=False),
        sa.Column("fee_pkr", sa.Integer(), server_default="0", nullable=False),
        sa.Column("reference", sa.String(length=200), nullable=True),
        sa.Column("status", sa.String(length=50), nullable=False),
        sa.Column(
            "created_by",
            UUID,
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.CheckConstraint(
            "kind IN ('charge', 'refund', 'payout')",
            name="check_payments_ledger_kind",
        ),
    )
    op.create_index("ix_payments_ledger_booking_id", "payments_ledger", ["booking_id"])
    op.create_index("ix_payments_ledger_kind", "payments_ledger", ["kind"])
    op.create_index("ix_payments_ledger_status", "payments_ledger", ["status"])


def downgrade() -> None:
    op.drop_table("payments_ledger")

    op.drop_column("bookings", "payment_mode")
    op.drop_column("bookings", "receipt_note")
    op.drop_column("bookings", "receipt_status")
    op.drop_column("bookings", "receipt_uploaded_at")
    op.drop_column("bookings", "receipt_url")
    op.drop_column("bookings", "phone_contact")
    op.drop_column("bookings", "meeting_url")

    op.drop_table("mentor_verification_checks")

    op.drop_column("mentor_profiles", "portfolio_links")
    op.drop_column("mentor_profiles", "intro_video_url")
    op.drop_column("mentor_profiles", "outcome_statement")
    op.drop_column("mentor_profiles", "years_of_experience")
