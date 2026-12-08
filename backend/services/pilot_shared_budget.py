"""Transactional shared budget accounting. No prompts or credentials are stored.

The caller must reserve a validated conservative maximum before any network I/O.
Unknown outcomes remain fully reserved. This module does not compute provider prices.
"""
from __future__ import annotations

from sqlalchemy import text
from sqlalchemy.engine import Engine

CAP = 10_000_000  # microdollars; lifetime pilot cap, never a monthly reset


class BudgetUnavailable(RuntimeError):
    pass


def reserve(engine: Engine, request_id: str, maximum: int) -> None:
    if not request_id or len(request_id) > 64 or type(maximum) is not int or not 0 < maximum <= CAP:
        raise BudgetUnavailable("Invalid budget reservation")
    with engine.begin() as db:
        # The row update is atomic in PostgreSQL across workers and replicas. A missing
        # or corrupt budget row is never initialized automatically on a request.
        result = db.execute(text("UPDATE si_pilot_budget SET committed = committed + :amount WHERE id = 1 AND committed >= 0 AND committed + :amount <= :cap"), {"amount": maximum, "cap": CAP})
        if result.rowcount != 1:
            raise BudgetUnavailable("Pilot budget unavailable or exhausted")
        db.execute(text("INSERT INTO si_pilot_reservations (id, reserved) VALUES (:id, :amount)"), {"id": request_id, "amount": maximum})


def reconcile(engine: Engine, request_id: str, actual: int, input_tokens: int, output_tokens: int) -> None:
    if not request_id or any(type(n) is not int or n < 0 for n in (actual, input_tokens, output_tokens)):
        raise BudgetUnavailable("Invalid usage")
    with engine.begin() as db:
        result = db.execute(text("UPDATE si_pilot_reservations SET actual = :actual, input_tokens = :input, output_tokens = :output WHERE id = :id AND actual IS NULL AND reserved >= :actual RETURNING reserved"), {"id": request_id, "actual": actual, "input": input_tokens, "output": output_tokens}).first()
        if result is None:
            raise BudgetUnavailable("Invalid or settled reservation")
        released = result[0] - actual
        updated = db.execute(text("UPDATE si_pilot_budget SET committed = committed - :released WHERE id = 1 AND committed >= :released"), {"released": released})
        if updated.rowcount != 1:
            raise BudgetUnavailable("Pilot budget unavailable")
