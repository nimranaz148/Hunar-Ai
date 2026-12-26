"""demo_login feature flag for the login page "Try as ..." buttons.

Revision ID: 0029_demo_login_flag
Revises: 0028_schema_drift
Create Date: 2026-12-26 00:00:00.000000
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0029_demo_login_flag"
down_revision: str | None = "0028_schema_drift"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        """
        INSERT INTO feature_flags (key, name, description, is_enabled)
        VALUES ('demo_login', 'Demo sign-in',
                'One-click "Try as Entrepreneur / Mentor" buttons on the login page. '
                'Signs visitors into the shared demo accounts; never an admin. '
                'Switch off when real users join.',
                true)
        ON CONFLICT (key) DO NOTHING
        """
    )


def downgrade() -> None:
    op.execute("DELETE FROM feature_flags WHERE key = 'demo_login'")
