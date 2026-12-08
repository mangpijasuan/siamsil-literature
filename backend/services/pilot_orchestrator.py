"""Private pilot orchestration. This module does not mount routes or make network calls.

The future caller must authenticate the owner and derive its cost ceiling from an
independently verified model-specific token bound and current pricing. The injected
transport must make exactly one request and must not retry or follow redirects.
"""
from __future__ import annotations

from collections.abc import Callable
from uuid import uuid4

from sqlalchemy.engine import Engine

from services.pilot_metering import InvalidUsage, Rates, openai_usage
from services.pilot_shared_budget import reconcile, reserve
from services.provider_protocol import ProviderRequest, response_text


class PilotUnavailable(RuntimeError):
    pass


def run_openai(*, engine: Engine, request: ProviderRequest, rates: Rates,
               maximum_cost: int, transport: Callable[[ProviderRequest], object]) -> dict:
    """Reserve before dispatch; retain full reserve on any ambiguous outcome."""
    if request.url != "https://api.openai.com/v1/responses":
        raise PilotUnavailable("Unsupported provider")
    request_id = uuid4().hex
    try:
        reserve(engine, request_id, maximum_cost)
    except Exception:
        raise PilotUnavailable("Pilot budget unavailable") from None
    try:
        response = transport(request)
        input_tokens, output_tokens, actual = openai_usage(response, rates)
        # Refuse to release funds or show output if usage exceeds the reservation.
        if actual > maximum_cost:
            raise InvalidUsage("Usage exceeds reservation")
        reconcile(engine, request_id, actual, input_tokens, output_tokens)
        answer = response_text("openai", response)
    except Exception:
        # No source text, provider response or exception contents are exposed.
        raise PilotUnavailable("Pilot response unavailable") from None
    return {"answer": answer, "label": "AI-generated · Unreviewed", "input_tokens": input_tokens,
            "output_tokens": output_tokens, "cost_microdollars": actual}
