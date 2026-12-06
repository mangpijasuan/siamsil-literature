"""Feedback on experimental translations: validation, de-duplication and the queue cap.

The text is a stranger's. It is normalised (NFC, control characters removed, trimmed), checked for size, and stored
only as a pending proposal. Nothing here reads, logs or echoes it back beyond the one stored row."""

from __future__ import annotations

import hashlib
import re
import unicodedata
from dataclasses import dataclass

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from models import UserTranslationSuggestion

MAX_SOURCE = 500
MAX_TEXT = 2000
# Refuse new feedback when this many are already waiting, so the queue cannot be used to fill the database.
MAX_PENDING = 20_000
_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


class SuggestionRejected(ValueError):
    """The submission is not acceptable. The message is fixed text and never contains the submitted text."""


class QueueFull(RuntimeError):
    pass


@dataclass(frozen=True)
class Stored:
    id: str
    duplicate: bool


def clean(value: str | None, limit: int) -> str | None:
    if value is None:
        return None
    text = _CONTROL.sub("", unicodedata.normalize("NFC", value)).strip()
    if len(text) > limit:
        raise SuggestionRejected("The text is too long.")
    return text or None


def content_hash(kind: str, direction: str, source: str, output: str, proposed: str | None, system: str | None) -> str:
    parts = (kind, direction, source, output, proposed or "", system or "")
    return hashlib.sha256("\x1f".join(parts).encode("utf-8")).hexdigest()


def record(
    session: Session, *, kind: str, direction: str, source_text: str, output_text: str, proposed_text: str | None,
    system: str | None, system_version: str | None,
) -> Stored:
    source = clean(source_text, MAX_SOURCE)
    output = clean(output_text, MAX_TEXT)
    proposed = clean(proposed_text, MAX_TEXT)
    system = clean(system, 200)
    version = clean(system_version, 80)
    if not source or not output:
        raise SuggestionRejected("The source text and the translation are required.")
    if kind == "edit":
        if not proposed:
            raise SuggestionRejected("An edit needs the corrected text.")
        if proposed == output:
            raise SuggestionRejected("The text was not changed.")
    elif proposed is not None:
        raise SuggestionRejected("A Good mark carries no edit.")
    digest = content_hash(kind, direction, source, output, proposed, system)
    existing = session.scalar(select(UserTranslationSuggestion.id).where(UserTranslationSuggestion.content_hash == digest))
    if existing is not None:
        return Stored(str(existing), True)
    waiting = session.scalar(select(func.count()).select_from(UserTranslationSuggestion).where(UserTranslationSuggestion.review_status == "pending"))
    if (waiting or 0) >= MAX_PENDING:
        raise QueueFull("The review queue is full.")
    row = session.execute(
        insert(UserTranslationSuggestion).values(
            content_hash=digest, kind=kind, direction=direction, source_text=source, output_text=output,
            proposed_text=proposed, system=system, system_version=version,
        ).on_conflict_do_nothing(index_elements=["content_hash"]).returning(UserTranslationSuggestion.id)
    ).scalar_one_or_none()
    if row is None:  # a concurrent identical submission won the race
        winner = session.scalar(select(UserTranslationSuggestion.id).where(UserTranslationSuggestion.content_hash == digest))
        return Stored(str(winner), True)
    return Stored(str(row), False)
