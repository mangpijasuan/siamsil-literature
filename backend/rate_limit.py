from __future__ import annotations

import hashlib
import hmac
import threading
import time
from collections import defaultdict

from fastapi import HTTPException, Request

from settings import get_settings, parse_partner_keys

PARTNER_HEADER = "X-Siamsil-Key"

WINDOW_SECONDS = 60


class FixedWindowLimiter:
    """Per-process request counter per (client, bucket) and one-minute window.

    Enough for a single API instance. Multiple instances need a shared store
    such as Redis, added when the deployment scales out.
    """

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._counts: dict[tuple[str, str, int], int] = defaultdict(int)

    def hit(self, client: str, bucket: str, limit: int, now: float | None = None) -> int | None:
        """Count a request. Returns seconds to wait when over the limit, else None."""
        now = time.time() if now is None else now
        window = int(now // WINDOW_SECONDS)
        with self._lock:
            if len(self._counts) > 50_000:
                self._counts = defaultdict(int, {k: v for k, v in self._counts.items() if k[2] == window})
            key = (client, bucket, window)
            self._counts[key] += 1
            if self._counts[key] > limit:
                return max(1, int((window + 1) * WINDOW_SECONDS - now))
        return None


limiter = FixedWindowLimiter()


def partner(request: Request) -> tuple[str, int] | None:
    """The partner application a request comes from, by its X-Siamsil-Key, with its per-minute allowance.

    None without the header. A header that matches no configured key is refused (401), so a misconfigured partner
    finds out at once instead of silently sharing the anonymous limit."""
    key = request.headers.get(PARTNER_HEADER)
    if key is None:
        return None
    configured = get_settings().partner_keys
    partners = parse_partner_keys(configured.get_secret_value()) if configured is not None else {}
    digest = hashlib.sha256(key.strip().encode("utf-8")).hexdigest()
    for known, entry in partners.items():
        if hmac.compare_digest(known, digest):
            request.state.partner = entry[0]
            return entry
    raise HTTPException(status_code=401, detail="Unknown API key.")


def refuse_partners(detail: str):
    """FastAPI dependency for a route that partner applications may not use, whatever their allowance."""

    def dependency(request: Request) -> None:
        if partner(request) is not None:
            raise HTTPException(status_code=403, detail=detail)

    return dependency


def rate_limited(bucket: str, per_minute: int | None = None):
    """FastAPI dependency enforcing SIAMSIL_RATE_LIMIT_PER_MINUTE for one bucket of routes, per client address, or a
    partner application's own allowance when it sends its key (SIAMSIL_PARTNER_KEYS)."""

    def dependency(request: Request) -> None:
        known = partner(request)
        if known is not None:
            client, limit = f"partner:{known[0]}", known[1]
        else:
            limit = get_settings().rate_limit_per_minute
            if limit <= 0:
                return
            client = request.client.host if request.client else "unknown"
        if per_minute is not None:
            limit = min(limit, per_minute)
        retry_after = limiter.hit(client, bucket, limit)
        if retry_after is not None:
            raise HTTPException(
                status_code=429,
                detail="Too many requests. Please wait and try again.",
                headers={"Retry-After": str(retry_after)},
            )

    return dependency
