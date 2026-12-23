"""rename legacy cost_pkr key to amount_pkr in products.cost_inputs

Revision ID: 0017_cost_inputs_amount_key
Revises: 0016_generated_by
Create Date: 2026-10-31 10:00:00.000000

Early seeds wrote cost lines as {"label", "cost_pkr"}; the pricing code reads "amount_pkr",
so those products priced at zero cost and a fake 100% margin (v3 P0.16). Data-only: rewrites
each cost line that has cost_pkr and no amount_pkr. Idempotent, so it is safe on any database.
"""

from collections.abc import Sequence

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0017_cost_inputs_amount_key"
down_revision: str | None = "0016_generated_by"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        """
        UPDATE products
        SET cost_inputs = (
            SELECT jsonb_agg(
                CASE
                    WHEN elem ? 'cost_pkr' AND NOT elem ? 'amount_pkr'
                    THEN (elem - 'cost_pkr') || jsonb_build_object('amount_pkr', elem -> 'cost_pkr')
                    ELSE elem
                END
                ORDER BY ord
            )
            FROM jsonb_array_elements(cost_inputs) WITH ORDINALITY AS t(elem, ord)
        )
        WHERE jsonb_typeof(cost_inputs) = 'array'
          AND jsonb_array_length(cost_inputs) > 0
          AND jsonb_path_exists(cost_inputs, '$[*].cost_pkr')
        """
    )


def downgrade() -> None:
    # Nothing to undo: amount_pkr is the only key the application has ever read.
    pass
