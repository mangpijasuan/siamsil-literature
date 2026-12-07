"""The owner's decision state machine for a reader suggestion (docs/SUGGESTION_REVIEW_SCREEN_PLAN.md, sections 3 and 4).

Pure: it says which state a decision leads to, which reasons each decision needs, and refuses the rest. It never accepts
anything by itself and nothing here reads the reader's text. `None` as a result means the suggestion is removed."""

from __future__ import annotations

import re
import unicodedata

STATUSES = ("pending", "accepted", "rejected", "deferred")
ACTIONS = ("accept", "reject", "defer", "reopen", "remove")
REASON_CODES: dict[str, tuple[str, ...]] = {
    "reject": ("wrong", "not_tedim", "unclear", "spam", "duplicate", "other"),
    "defer": ("needs_source", "needs_discussion", "later", "other"),
}
MAX_NOTE = 4000
_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


class IllegalSuggestionTransition(Exception):
    """The decision is not allowed from the suggestion's current state."""


class InvalidSuggestionDecision(ValueError):
    """The reason or note is not acceptable. The message is fixed text and never contains what was submitted."""


def transition(action: str, status: str) -> str | None:
    """The new status, or None when the suggestion is removed."""
    if action not in ACTIONS:
        raise IllegalSuggestionTransition("unknown decision")
    if status not in STATUSES:
        raise IllegalSuggestionTransition("unknown state")
    if action == "accept" and status in ("pending", "deferred"):
        return "accepted"
    if action == "reject" and status in ("pending", "deferred"):
        return "rejected"
    if action == "defer" and status == "pending":
        return "deferred"
    if action == "reopen" and status in ("accepted", "rejected", "deferred"):
        return "pending"
    if action == "remove":
        return None
    raise IllegalSuggestionTransition(f"a {status} suggestion cannot be {_past(action)}")


def _past(action: str) -> str:
    return {"accept": "accepted", "reject": "rejected", "defer": "deferred", "reopen": "reopened", "remove": "removed"}[action]


def clean_note(note: str | None) -> str | None:
    if note is None:
        return None
    text = _CONTROL.sub("", unicodedata.normalize("NFC", note)).strip()
    if len(text) > MAX_NOTE:
        raise InvalidSuggestionDecision("the note is too long")
    return text or None


def check_reason(action: str, reason_code: str | None, note: str | None) -> tuple[str | None, str | None]:
    """Validate and return (reason_code, note). Reject and defer need a code; other decisions take none; removing takes no note."""
    note = clean_note(note)
    if action in REASON_CODES:
        if reason_code not in REASON_CODES[action]:
            raise InvalidSuggestionDecision(f"a {action} needs a reason from the list")
        if reason_code == "other" and note is None:
            raise InvalidSuggestionDecision("an 'other' reason needs a note")
        return reason_code, note
    if reason_code is not None:
        raise InvalidSuggestionDecision(f"a {action} takes no reason code")
    if action == "remove" and note is not None:
        raise InvalidSuggestionDecision("a removal takes no note, so no text outlives it")
    return None, note
