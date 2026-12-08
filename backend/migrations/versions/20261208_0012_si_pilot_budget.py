"""Persistent single lifetime budget for the private SI pilot.

Revision ID: 20261208_0012
Revises: 20261207_0011
"""
from alembic import op
import sqlalchemy as sa

revision = "20261208_0012"
down_revision = "20261207_0011"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("si_pilot_budget", sa.Column("id", sa.Integer, primary_key=True),
                    sa.Column("committed", sa.BigInteger, nullable=False),
                    sa.CheckConstraint("id = 1 AND committed >= 0 AND committed <= 10000000", name="ck_si_pilot_budget_cap"))
    op.execute("INSERT INTO si_pilot_budget (id, committed) VALUES (1, 0)")
    op.create_table("si_pilot_reservations", sa.Column("id", sa.String(64), primary_key=True),
                    sa.Column("reserved", sa.BigInteger, nullable=False),
                    sa.Column("actual", sa.BigInteger), sa.Column("input_tokens", sa.Integer),
                    sa.Column("output_tokens", sa.Integer),
                    sa.CheckConstraint("reserved > 0 AND reserved <= 10000000", name="ck_si_pilot_reserved"),
                    sa.CheckConstraint("actual IS NULL OR (actual >= 0 AND actual <= reserved)", name="ck_si_pilot_actual"),
                    sa.CheckConstraint("(actual IS NULL AND input_tokens IS NULL AND output_tokens IS NULL) OR (actual IS NOT NULL AND input_tokens IS NOT NULL AND output_tokens IS NOT NULL AND input_tokens >= 0 AND output_tokens >= 0)", name="ck_si_pilot_usage"))


def downgrade():
    connection = op.get_bind()
    connection.execute(sa.text("LOCK TABLE si_pilot_budget, si_pilot_reservations IN ACCESS EXCLUSIVE MODE"))
    reservation_count = connection.execute(sa.text("SELECT COUNT(*) FROM si_pilot_reservations")).scalar_one()
    committed = connection.execute(sa.text("SELECT committed FROM si_pilot_budget WHERE id = 1")).scalar_one_or_none()
    if reservation_count != 0 or committed != 0:
        raise RuntimeError("Pilot budget records must not be dropped or reset by downgrade")
    op.drop_table("si_pilot_reservations")
    op.drop_table("si_pilot_budget")
