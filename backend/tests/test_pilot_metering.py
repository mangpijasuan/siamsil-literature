import pytest
from services.pilot_metering import InvalidUsage, Rates, charge, openai_usage


def test_cost_rounds_up_and_keeps_input_output_separate():
    rates = Rates(750_000, 4_500_000)
    assert charge(2000, 500, rates) == 3750
    assert charge(1, 0, rates) == 1
    assert openai_usage({"usage": {"input_tokens": 2000, "output_tokens": 500, "total_tokens": 2500}}, rates) == (2000, 500, 3750)


@pytest.mark.parametrize("usage", [None, {}, {"input_tokens": 1, "output_tokens": 2}, {"input_tokens": -1, "output_tokens": 2, "total_tokens": 1}, {"input_tokens": True, "output_tokens": 0, "total_tokens": 1}, {"input_tokens": 1, "output_tokens": 2, "total_tokens": 4}])
def test_missing_and_invalid_usage_fails_closed(usage):
    with pytest.raises(InvalidUsage):
        openai_usage({"usage": usage}, Rates(750_000, 4_500_000))


def test_missing_price_fails_closed():
    with pytest.raises(InvalidUsage):
        charge(1, 1, Rates(0, 100))
