from concurrent.futures import ThreadPoolExecutor

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.exc import IntegrityError

from services.pilot_shared_budget import BudgetUnavailable, reserve, reconcile


@pytest.fixture
def engine(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'shared.sqlite'}", connect_args={"timeout": 30})
    with engine.begin() as db:
        db.execute(text("CREATE TABLE si_pilot_budget (id INTEGER PRIMARY KEY, committed INTEGER NOT NULL)"))
        db.execute(text("INSERT INTO si_pilot_budget VALUES (1, 0)"))
        db.execute(text("CREATE TABLE si_pilot_reservations (id TEXT PRIMARY KEY, reserved INTEGER NOT NULL, actual INTEGER, input_tokens INTEGER, output_tokens INTEGER)"))
    return engine


def test_concurrent_workers_and_restart(engine):
    def attempt(i):
        try:
            reserve(engine, str(i), 1_000_000)
            return True
        except BudgetUnavailable:
            return False
    with ThreadPoolExecutor(max_workers=20) as pool:
        assert sum(pool.map(attempt, range(20))) == 10
    engine.dispose()
    with pytest.raises(BudgetUnavailable):
        reserve(engine, "after_restart", 1)


def test_settlement_unknown_duplicate_and_cap(engine):
    reserve(engine, "a", 6_000_000)
    with pytest.raises(IntegrityError):
        reserve(engine, "a", 1)
    with pytest.raises(BudgetUnavailable):
        reserve(engine, "b", 4_000_001)
    with pytest.raises(BudgetUnavailable):
        reconcile(engine, "a", 6_000_001, 1, 1)
    reconcile(engine, "a", 2_000_000, 100, 40)
    with pytest.raises(BudgetUnavailable):
        reconcile(engine, "a", 1, 1, 1)
    reserve(engine, "b", 8_000_000)
    with engine.connect() as db:
        assert db.execute(text("SELECT committed FROM si_pilot_budget")).scalar_one() == 10_000_000
        assert db.execute(text("SELECT input_tokens FROM si_pilot_reservations WHERE id='a'")).scalar_one() == 100


def test_missing_row_fails_closed(engine):
    with engine.begin() as db:
        db.execute(text("DELETE FROM si_pilot_budget"))
    with pytest.raises(BudgetUnavailable):
        reserve(engine, "x", 1)
