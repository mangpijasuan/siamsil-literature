"""Owner decisions on reader suggestions (SR-1, docs/SUGGESTION_REVIEW_SCREEN_PLAN.md).

One decision is one database step: the row is locked, checked against the version the owner saw, moved by the state
machine, and the decision is written to the append-only history and the audit log together, or not at all. The history,
the audit line and every error carry identifiers, states and the owner's own reason and note, never the reader's text.
Removing a suggestion deletes its row, and so its text, for good; the history line stays."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from models import AuditEvent, UserSuggestionDecision, UserTranslationSuggestion
from owner_review import suggestion_machine as machine
from owner_review.suggestion_machine import IllegalSuggestionTransition, InvalidSuggestionDecision

__all__ = [
    "IDEMPOTENCY_ACTION", "IllegalSuggestionTransition", "InvalidSuggestionDecision", "SuggestionConflict",
    "SuggestionReviewRepository", "SuggestionState", "UnknownSuggestion",
]

# The action names the shared idempotency table (owner_actions) records for these decisions.
IDEMPOTENCY_ACTION = {name: f"suggestion_{name}" for name in machine.ACTIONS}


class UnknownSuggestion(LookupError):
    """No such suggestion (or it was removed)."""


class SuggestionConflict(Exception):
    """The suggestion changed since the owner looked at it."""

    def __init__(self, current_row_version: int, current_status: str) -> None:
        super().__init__("the suggestion changed since you opened it")
        self.current_row_version = current_row_version
        self.current_status = current_status


@dataclass(frozen=True)
class SuggestionState:
    id: str
    status: str  # "removed" once the suggestion is deleted
    row_version: int


class SuggestionReviewRepository:
    def __init__(self, session: Session, *, owner_code: str) -> None:
        self.session = session
        self.owner_code = owner_code

    def state(self, suggestion_id: UUID | str) -> SuggestionState:
        row = self.session.execute(
            select(UserTranslationSuggestion.id, UserTranslationSuggestion.review_status, UserTranslationSuggestion.row_version)
            .where(UserTranslationSuggestion.id == suggestion_id)).one_or_none()
        if row is None:
            raise UnknownSuggestion("no such suggestion")
        return SuggestionState(str(row.id), row.review_status, row.row_version)

    def decide(
        self,
        suggestion_id: UUID | str,
        action: str,
        *,
        expected_row_version: int,
        reason_code: str | None = None,
        note: str | None = None,
        actor_user_id: UUID | None = None,
        request_id: str | None = None,
    ) -> SuggestionState:
        reason_code, note = machine.check_reason(action, reason_code, note)  # nothing is touched if this refuses
        row = self.session.scalars(
            select(UserTranslationSuggestion).where(UserTranslationSuggestion.id == suggestion_id)
            .with_for_update().execution_options(populate_existing=True)).first()
        if row is None:
            raise UnknownSuggestion("no such suggestion")
        if row.row_version != expected_row_version:
            raise SuggestionConflict(row.row_version, row.review_status)
        new_status = machine.transition(action, row.review_status)
        identifier = str(row.id)
        before_status, before_version = row.review_status, row.row_version

        with self.session.begin_nested():
            self.session.add(UserSuggestionDecision(
                suggestion_id=row.id, action=action, from_status=before_status, to_status=new_status or "removed",
                reason_code=reason_code, note=note, row_version_before=before_version, actor_code=self.owner_code,
                actor_user_id=actor_user_id, request_id=request_id))
            self.session.add(AuditEvent(
                actor_user_id=actor_user_id, action="suggestion.decided", target_type="user_translation_suggestion",
                target_id=identifier, request_id=request_id,
                event_data={"decision": action, "from": before_status, "to": new_status or "removed",
                            "reason_code": reason_code, "row_version_before": before_version}))
            if new_status is None:
                self.session.delete(row)
                self.session.flush()
                return SuggestionState(identifier, "removed", before_version)
            row.review_status = new_status
            row.row_version = before_version + 1
            row.decided_at = None if new_status == "pending" else func.now()
            row.decision_reason_code = None if new_status == "pending" else reason_code
            row.decision_note = None if new_status == "pending" else note
            self.session.flush()
        return SuggestionState(identifier, new_status, before_version + 1)

    def history(self, suggestion_id: UUID | str) -> list[dict[str, Any]]:
        rows = self.session.scalars(
            select(UserSuggestionDecision).where(UserSuggestionDecision.suggestion_id == suggestion_id)
            .order_by(UserSuggestionDecision.id)).all()
        return [{"action": r.action, "from": r.from_status, "to": r.to_status, "reason_code": r.reason_code, "note": r.note,
                 "actor_code": r.actor_code, "at": r.created_at.isoformat() if r.created_at else None} for r in rows]
