import pytest
from sqlalchemy import create_engine, text

from services.pilot_metering import Rates
from services.pilot_orchestrator import PilotUnavailable, run_openai
from services.provider_protocol import ProviderRequest


@pytest.fixture
def engine(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'pilot.sqlite'}")
    with engine.begin() as db:
        db.execute(text("CREATE TABLE si_pilot_budget (id INTEGER PRIMARY KEY, committed INTEGER NOT NULL)"))
        db.execute(text("INSERT INTO si_pilot_budget VALUES (1, 0)"))
        db.execute(text("CREATE TABLE si_pilot_reservations (id TEXT PRIMARY KEY, reserved INTEGER NOT NULL, actual INTEGER, input_tokens INTEGER, output_tokens INTEGER)"))
    return engine


def test_reserves_before_transport_and_reconciles(engine):
    request = ProviderRequest("https://api.openai.com/v1/responses", {}, {})
    def fake(_):
        with engine.connect() as db:
            assert db.execute(text("SELECT committed FROM si_pilot_budget")).scalar_one() == 10000
        return {"status": "completed", "usage": {"input_tokens": 2000, "output_tokens": 500, "total_tokens": 2500}, "output": [{"type": "message", "content": [{"type": "output_text", "text": "Hello"}]}]}
    result = run_openai(engine=engine, request=request, rates=Rates(750_000, 4_500_000), maximum_cost=10000, transport=fake)
    assert result["cost_microdollars"] == 3750
    assert result["label"] == "AI-generated · Unreviewed"
    with engine.connect() as db:
        assert db.execute(text("SELECT committed FROM si_pilot_budget")).scalar_one() == 3750


def test_uncertain_transport_retains_reservation(engine):
    def fake(_):
        raise RuntimeError("private provider details")
    with pytest.raises(PilotUnavailable, match="Pilot response unavailable"):
        run_openai(engine=engine, request=ProviderRequest("https://api.openai.com/v1/responses", {}, {}), rates=Rates(1, 1), maximum_cost=10000, transport=fake)
    with engine.connect() as db:
        assert db.execute(text("SELECT committed FROM si_pilot_budget")).scalar_one() == 10000


def test_budget_exhaustion_never_dispatches(engine):
    called = []
    with pytest.raises(PilotUnavailable):
        run_openai(engine=engine, request=ProviderRequest("https://api.openai.com/v1/responses", {}, {}), rates=Rates(1, 1), maximum_cost=10_000_001, transport=lambda _: called.append(True))
    assert not called
