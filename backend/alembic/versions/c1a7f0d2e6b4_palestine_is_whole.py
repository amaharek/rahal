"""palestine_is_whole

The map no longer has a unit called ISR, and saved games that name it could not be opened.
"""

from alembic import op

revision = "c1a7f0d2e6b4"
down_revision = "428bba268949"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("update planned_routes set blocked = blocked - 'ISR' where blocked ? 'ISR'")
    op.execute("update challenges set blocked = blocked - 'ISR' where blocked ? 'ISR'")
    op.execute("update games set blocked = blocked - 'ISR' where blocked ? 'ISR'")
    # Guessing it now means guessing Palestine, unless the game already has Palestine in it.
    op.execute(
        """
        update games set guesses = (
            select jsonb_agg(
                case when g ->> 'unit' = 'ISR' then jsonb_set(g, '{unit}', '"PSE"') else g end
                order by place
            )
            from jsonb_array_elements(guesses) with ordinality as each_one (g, place)
        )
        where guesses @> '[{"unit": "ISR"}]' and not guesses @> '[{"unit": "PSE"}]'
            and 'PSE' not in (start, "end") and not blocked ? 'PSE'
        """
    )
    op.execute(
        """
        update games set guesses = (
            select coalesce(jsonb_agg(g order by place), '[]')
            from jsonb_array_elements(guesses) with ordinality as each_one (g, place)
            where g ->> 'unit' <> 'ISR'
        )
        where guesses @> '[{"unit": "ISR"}]'
        """
    )
    op.execute("update games set hinted = null where hinted = 'ISR'")


def downgrade() -> None:
    pass
