"""Fail-closed cost calculation; rates must be verified by the operator.

Rates are microdollars per million tokens. This module does not infer token counts,
make provider calls, or guarantee rates supplied by configuration are current.
"""
from __future__ import annotations

from dataclasses import dataclass


class InvalidUsage(ValueError):
    pass


@dataclass(frozen=True)
class Rates:
    input_microdollars_per_million: int
    output_microdollars_per_million: int


def charge(input_tokens: int, output_tokens: int, rates: Rates) -> int:
    values = (input_tokens, output_tokens, rates.input_microdollars_per_million, rates.output_microdollars_per_million)
    if any(type(value) is not int or value < 0 for value in values) or not all(values[2:]):
        raise InvalidUsage("Token counts and positive configured rates are required")
    numerator = input_tokens * values[2] + output_tokens * values[3]
    return (numerator + 999_999) // 1_000_000


def openai_usage(response: object, rates: Rates) -> tuple[int, int, int]:
    """Treat malformed, missing or unreasonable usage as unknown, never free."""
    if not isinstance(response, dict) or not isinstance(response.get("usage"), dict):
        raise InvalidUsage("Provider usage unavailable")
    usage = response["usage"]
    input_tokens = usage.get("input_tokens")
    output_tokens = usage.get("output_tokens")
    total = usage.get("total_tokens")
    if (type(input_tokens) is not int or type(output_tokens) is not int or type(total) is not int
            or input_tokens < 0 or output_tokens < 0 or total != input_tokens + output_tokens):
        raise InvalidUsage("Provider usage unavailable")
    return input_tokens, output_tokens, charge(input_tokens, output_tokens, rates)
