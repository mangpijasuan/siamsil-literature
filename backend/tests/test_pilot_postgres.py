"""Postgres concurrency integration, restricted to the dedicated CI test database."""
import os
from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

from services.pilot_shared_budget import BudgetUnavailable, reserve, reconcile


def test_concurrent_reservations_on_postgres():
    url = os.environ.get("SIAMSIL_DATABASE_URL", "")
    if not url.startswith("postgresql"):
        pytest.skip("PostgreSQL test database not configured")
    if os.environ.get("SIAMSIL_ENVIRONMENT") != "test" or not (make_url(url).database or "").endswith("_test"):
        pytest.fail("Pilot integration requires a dedicated *_test database in test mode")
    engine = create_engine(url, pool_size=20, max_overflow=0)
    marker = uuid4().hex
    with engine.connect() as db:
        assert db.execute(text("SELECT committed FROM si_pilot_budget WHERE id=1")).scalar_one() == 0
        assert db.execute(text("SELECT COUNT(*) FROM si_pilot_reservations")).scalar_one() == 0

    def attempt(i):
        try:
            reserve(engine, f"{marker}-{i}", 1_000_000)
            return True
        except BudgetUnavailable:
            return False

    try:
        with ThreadPoolExecutor(max_workers=20) as pool:
            assert sum(pool.map(attempt, range(20))) == 10
        with engine.connect() as db:
            row = db.execute(text("SELECT id FROM si_pilot_reservations LIMIT 1")).scalar_one()
        reconcile(engine, row, 0, 1, 1)
        reserve(engine, f"{marker}-replacement", 1_000_000)
        with pytest.raises(BudgetUnavailable):
            reserve(engine, f"{marker}-overflow", 1)
    finally:
        # The initial empty-ledger assertion and CI-only database restriction protect data.
        with engine.begin() as db:
            db.execute(text("DELETE FROM si_pilot_reservations WHERE id LIKE :prefix"), {"prefix": marker + "-%"})
            db.execute(text("UPDATE si_pilot_budget SET committed=0 WHERE id=1"))
        engine.dispose()
