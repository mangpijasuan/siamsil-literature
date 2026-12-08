"""Shared pilot ledger metadata, matching migration 20261208_0012."""
import sqlalchemy as sa
from models.base import Base

si_pilot_budget = sa.Table(
    "si_pilot_budget", Base.metadata,
    sa.Column("id", sa.Integer, primary_key=True),
    sa.Column("committed", sa.BigInteger, nullable=False),
    sa.CheckConstraint("id = 1 AND committed >= 0 AND committed <= 10000000", name="ck_si_pilot_budget_cap"),
)
si_pilot_reservations = sa.Table(
    "si_pilot_reservations", Base.metadata,
    sa.Column("id", sa.String(64), primary_key=True),
    sa.Column("reserved", sa.BigInteger, nullable=False),
    sa.Column("actual", sa.BigInteger),
    sa.Column("input_tokens", sa.Integer),
    sa.Column("output_tokens", sa.Integer),
    sa.CheckConstraint("reserved > 0 AND reserved <= 10000000", name="ck_si_pilot_reserved"),
    sa.CheckConstraint("actual IS NULL OR (actual >= 0 AND actual <= reserved)", name="ck_si_pilot_actual"),
    sa.CheckConstraint("(actual IS NULL AND input_tokens IS NULL AND output_tokens IS NULL) OR (actual IS NOT NULL AND input_tokens IS NOT NULL AND output_tokens IS NOT NULL AND input_tokens >= 0 AND output_tokens >= 0)", name="ck_si_pilot_usage"),
)
