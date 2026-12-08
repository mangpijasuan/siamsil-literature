"""Provider request/response protocol for a future private pilot.

Not connected to any endpoint. Callers must enforce rights, budgets, authorization,
provider-specific processing terms and development-only restrictions before any network I/O.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any, Literal

Provider = Literal["openai", "gemini", "anthropic"]
MODEL_NAME = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$")


@dataclass(frozen=True)
class ProviderRequest:
    url: str
    headers: dict[str, str] = field(repr=False)
    body: dict[str, Any] = field(repr=False)


def build_request(provider: Provider, model: str, key: str, instruction: str, text: str, max_output_tokens: int = 400) -> ProviderRequest:
    """Create a bounded request; callers must not log the returned headers or body."""
    if not MODEL_NAME.fullmatch(model) or not key.strip() or not instruction.strip() or not text.strip():
        raise ValueError("Provider configuration and input are required")
    if not 1 <= max_output_tokens <= 1200 or len(text) > 10000 or len(instruction) > 10000:
        raise ValueError("Request exceeds pilot limits")
    common = {"Content-Type": "application/json"}
    if provider == "openai":
        return ProviderRequest("https://api.openai.com/v1/responses", {**common, "Authorization": f"Bearer {key}"}, {"model": model, "instructions": instruction, "input": text, "max_output_tokens": max_output_tokens, "store": False})
    if provider == "gemini":
        return ProviderRequest(f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent", {**common, "x-goog-api-key": key}, {"systemInstruction": {"parts": [{"text": instruction}]}, "contents": [{"role": "user", "parts": [{"text": text}]}], "generationConfig": {"maxOutputTokens": max_output_tokens}})
    if provider == "anthropic":
        return ProviderRequest("https://api.anthropic.com/v1/messages", {**common, "x-api-key": key, "anthropic-version": "2023-06-01"}, {"model": model, "system": instruction, "messages": [{"role": "user", "content": text}], "max_tokens": max_output_tokens})
    raise ValueError("Unknown provider")


def response_text(provider: Provider, response: dict[str, Any]) -> str:
    """Reject incomplete, blocked and malformed responses; never echo provider errors."""
    try:
        if provider == "openai" and response.get("status") == "completed":
            parts = [part["text"] for item in response["output"] if item.get("type") == "message" for part in item["content"] if part.get("type") == "output_text"]
        elif provider == "gemini":
            candidate = response["candidates"][0]
            if candidate.get("finishReason") != "STOP":
                raise ValueError
            parts = [part["text"] for part in candidate["content"]["parts"] if "text" in part]
        elif provider == "anthropic" and response.get("stop_reason") == "end_turn":
            parts = [item["text"] for item in response["content"] if item.get("type") == "text"]
        else:
            raise ValueError
        text = "\n".join(parts).strip()
        if not text:
            raise ValueError
        return text
    except (KeyError, IndexError, TypeError, AttributeError, ValueError):
        raise ValueError("Provider response unavailable") from None
