"""Pure access decisions for future subscription integration; not wired to public routes."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from enum import Enum


class AccessDecision(str, Enum):
    ALLOW = "allow"
    SIGN_IN = "sign_in"
    UPGRADE = "upgrade"
    UNAVAILABLE = "unavailable"


@dataclass(frozen=True)
class CapabilityGrant:
    capability: str
    valid_from: datetime
    valid_until: datetime


def decide_access(*, user_id: str | None, capability: str, grants: list[CapabilityGrant] | None, now: datetime) -> AccessDecision:
    """Require an authenticated user and an unexpired grant; unavailable state fails closed.

    This function does not enforce quotas, authenticate callers, query storage, or process payments.
    All timestamps must be timezone-aware so the boundary is unambiguous.
    """
    if not user_id:
        return AccessDecision.SIGN_IN
    if grants is None:
        return AccessDecision.UNAVAILABLE
    if now.tzinfo is None or now.utcoffset() is None:
        raise ValueError("now must be timezone-aware")
    instant = now.astimezone(timezone.utc)
    for grant in grants:
        if grant.valid_from.tzinfo is None or grant.valid_from.utcoffset() is None or grant.valid_until.tzinfo is None or grant.valid_until.utcoffset() is None:
            raise ValueError("grant timestamps must be timezone-aware")
        if grant.capability == capability and grant.valid_from <= instant < grant.valid_until:
            return AccessDecision.ALLOW
    return AccessDecision.UPGRADE
