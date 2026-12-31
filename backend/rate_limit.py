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
MAX_TRACKED_KEYS = 50_000


class FixedWindowLimiter:
    """Per-process request counter per (client, bucket) and one-minute window.

    Enough for a single API instance. Multiple instances need a shared store
    such as Redis, added when the deployment scales out.
    """

    def __init__(self, max_keys: int = MAX_TRACKED_KEYS) -> None:
        self._lock = threading.Lock()
        self._counts: dict[tuple[str, str, int], int] = defaultdict(int)
        self._max_keys = max_keys

    def hit(self, client: str, bucket: str, limit: int, now: float | None = None) -> int | None:
        """Count a request. Returns seconds to wait when over the limit, else None."""
        now = time.time() if now is None else now
        window = int(now // WINDOW_SECONDS)
        key = (client, bucket, window)
        with self._lock:
            if key not in self._counts and len(self._counts) >= self._max_keys:
                # Drop expired windows first; if the current window alone is saturated
                # (for example by spoofed keys), evict the oldest entries to cap memory.
                current = {k: v for k, v in self._counts.items() if k[2] == window}
                if len(current) >= self._max_keys:
                    drop = len(current) - self._max_keys + 1
                    for stale_key in list(current.keys())[:drop]:
                        del current[stale_key]
                self._counts = defaultdict(int, current)
            self._counts[key] += 1
            if self._counts[key] > limit:
                return max(1, int((window + 1) * WINDOW_SECONDS - now))
        return None


limiter = FixedWindowLimiter()
_partner_cache_lock = threading.Lock()
_partner_cache_raw: str | None = None
_partner_cache_parsed: dict[str, tuple[str, int]] = {}


def _cached_partners(raw: str) -> dict[str, tuple[str, int]]:
    global _partner_cache_raw, _partner_cache_parsed
    with _partner_cache_lock:
        if raw != _partner_cache_raw:
            _partner_cache_parsed = parse_partner_keys(raw)
            _partner_cache_raw = raw
        return _partner_cache_parsed


def partner(request: Request) -> tuple[str, int] | None:
    """The partner application a request comes from, by its X-Siamsil-Key, with its per-minute allowance.

    None without the header. A header that matches no configured key is refused (401), so a misconfigured partner
    finds out at once instead of silently sharing the anonymous limit."""
    key = request.headers.get(PARTNER_HEADER)
    if key is None:
        return None
    configured = get_settings().partner_keys
    partners = _cached_partners(configured.get_secret_value()) if configured is not None else {}
    digest = hashlib.sha256(key.strip().encode("utf-8")).hexdigest()
    for known, entry in partners.items():
        if hmac.compare_digest(known, digest):
            request.state.partner = entry[0]
            return entry
    raise HTTPException(status_code=401, detail="Unknown API key.")


def check_ip_limit(request: Request, bucket: str, per_minute: int) -> None:
    """Apply an IP-based fixed-window limit directly (used before OIDC/DB work)."""
    if per_minute <= 0:
        return
    client = request.client.host if request.client else "unknown"
    retry_after = limiter.hit(client, bucket, per_minute)
    if retry_after is not None:
        raise HTTPException(
            status_code=429,
            detail="Too many requests. Please wait and try again.",
            headers={"Retry-After": str(retry_after)},
        )


def rate_limited(bucket: str, per_minute: int | None = None, *, multiplier: int = 1, cap_partners: bool = False):
    """FastAPI dependency enforcing SIAMSIL_RATE_LIMIT_PER_MINUTE for one bucket of routes, per client address, or a
    partner application's own allowance when it sends its key (SIAMSIL_PARTNER_KEYS).

    `per_minute` holds one route below the general limit. It binds anonymous callers: a partner keeps the allowance the
    owner issued with its key (`partner_key.py --per-minute`), so a 600 a minute key is not cut to 20 on a route that is
    only costly for anonymous traffic. Routes that write or sign people in (feedback, identity, speech) set
    `cap_partners`, so their cap holds for every caller."""

    def dependency(request: Request) -> None:
        known = partner(request)
        if known is not None:
            client, limit = f"partner:{known[0]}", known[1]
            if per_minute is not None and cap_partners:
                limit = min(limit, per_minute)
        else:
            base_limit = get_settings().rate_limit_per_minute
            if base_limit <= 0:
                return
            limit = base_limit * max(1, multiplier)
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

    # Read by tests that pin which routes cap partners (backend/tests/test_partner_api.py).
    dependency.bucket = bucket  # type: ignore[attr-defined]
    dependency.per_minute = per_minute  # type: ignore[attr-defined]
    dependency.cap_partners = cap_partners  # type: ignore[attr-defined]
    return dependency
