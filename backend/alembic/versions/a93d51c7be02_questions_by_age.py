"""questions by age"""

import sqlalchemy as sa

from alembic import op

revision = "a93d51c7be02"
down_revision = "fb28647e19a5"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # The days saved so far had the questions that adults get now.
    for table in ("question_days", "question_tries"):
        op.add_column(
            table, sa.Column("ages", sa.String(8), nullable=False, server_default="adults")
        )
        op.alter_column(table, "ages", server_default=None)
    op.drop_constraint("question_days_pkey", "question_days")
    op.create_primary_key("question_days_pkey", "question_days", ["day", "ages"])


def downgrade() -> None:
    op.execute("delete from question_days where ages <> 'adults'")
    op.execute("delete from question_tries where ages <> 'adults'")
    op.drop_constraint("question_days_pkey", "question_days")
    op.create_primary_key("question_days_pkey", "question_days", ["day"])
    op.drop_column("question_tries", "ages")
    op.drop_column("question_days", "ages")
