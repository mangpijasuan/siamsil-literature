from __future__ import annotations

import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import BigInteger, Boolean, CheckConstraint, DateTime, ForeignKey, Identity, Index, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from models.base import Base


class UserTranslationSuggestion(Base):
    """A reader's feedback on an experimental machine translation, waiting for the owner's review.

    Always `origin = 'user_submitted'`: it is a proposal by an unverified member of the public, never a Siamsil
    translation, never added to the dictionary or corpus, and never used for training (`excluded_from_training` is
    fixed true by a check). Only the owner can change `review_status`, and that decision is a linguistic judgement
    (docs/GOVERNANCE.md), not rights clearance. No account, address or device identifier is stored."""

    __tablename__ = "user_translation_suggestions"
    __table_args__ = (
        CheckConstraint("origin = 'user_submitted'", name="ck_user_suggestions_origin"),
        CheckConstraint("excluded_from_training IS TRUE", name="ck_user_suggestions_no_training"),
        CheckConstraint("kind IN ('good', 'edit')", name="ck_user_suggestions_kind"),
        CheckConstraint("direction IN ('en-ctd', 'ctd-en')", name="ck_user_suggestions_direction"),
        CheckConstraint("review_status IN ('pending', 'accepted', 'rejected', 'deferred')", name="ck_user_suggestions_status"),
        CheckConstraint("(kind = 'edit') = (proposed_text IS NOT NULL)", name="ck_user_suggestions_edit_has_text"),
        CheckConstraint("char_length(source_text) BETWEEN 1 AND 500", name="ck_user_suggestions_source_length"),
        CheckConstraint("char_length(output_text) BETWEEN 1 AND 2000", name="ck_user_suggestions_output_length"),
        CheckConstraint("proposed_text IS NULL OR char_length(proposed_text) BETWEEN 1 AND 2000", name="ck_user_suggestions_proposed_length"),
        CheckConstraint("row_version >= 1", name="ck_user_suggestions_row_version"),
        CheckConstraint("(review_status = 'pending') = (decided_at IS NULL)", name="ck_user_suggestions_decided_at"),
        CheckConstraint(
            "decision_reason_code IS NULL OR decision_reason_code IN "
            "('wrong', 'not_tedim', 'unclear', 'spam', 'duplicate', 'needs_source', 'needs_discussion', 'later', 'other')",
            name="ck_user_suggestions_reason_code"),
        CheckConstraint("decision_note IS NULL OR char_length(decision_note) BETWEEN 1 AND 4000", name="ck_user_suggestions_note_length"),
        Index("ix_user_suggestions_queue", "review_status", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    content_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    origin: Mapped[str] = mapped_column(String(16), nullable=False, default="user_submitted", server_default="user_submitted")
    kind: Mapped[str] = mapped_column(String(8), nullable=False)
    direction: Mapped[str] = mapped_column(String(8), nullable=False)
    source_text: Mapped[str] = mapped_column(Text, nullable=False)
    output_text: Mapped[str] = mapped_column(Text, nullable=False)
    proposed_text: Mapped[Optional[str]] = mapped_column(Text)
    system: Mapped[Optional[str]] = mapped_column(String(200))
    system_version: Mapped[Optional[str]] = mapped_column(String(80))
    review_status: Mapped[str] = mapped_column(String(16), nullable=False, default="pending", server_default="pending")
    excluded_from_training: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default="true")
    # The owner's decision (SR-1). The reader's text is never edited; only these fields change, and every change is
    # also written to user_suggestion_decisions.
    row_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    decided_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    decision_reason_code: Mapped[Optional[str]] = mapped_column(String(16))
    decision_note: Mapped[Optional[str]] = mapped_column(Text)


class UserSuggestionDecision(Base):
    """One owner decision on a reader suggestion, kept for good (append-only in the database itself).

    It holds identifiers, states and the owner's own reason and note, and never the reader's text, so removing a
    suggestion for personal data leaves nothing of it behind. `suggestion_id` has no foreign key on purpose: a removed
    suggestion's row is deleted, and this line stays."""

    __tablename__ = "user_suggestion_decisions"
    __table_args__ = (
        CheckConstraint("action IN ('accept', 'reject', 'defer', 'reopen', 'remove')", name="ck_user_suggestion_decisions_action"),
        CheckConstraint("from_status IN ('pending', 'accepted', 'rejected', 'deferred')", name="ck_user_suggestion_decisions_from"),
        CheckConstraint("to_status IN ('pending', 'accepted', 'rejected', 'deferred', 'removed')", name="ck_user_suggestion_decisions_to"),
        CheckConstraint("(action IN ('reject', 'defer')) = (reason_code IS NOT NULL)", name="ck_user_suggestion_decisions_reason"),
        CheckConstraint("action <> 'remove' OR note IS NULL", name="ck_user_suggestion_decisions_remove_no_note"),
        CheckConstraint("note IS NULL OR char_length(note) BETWEEN 1 AND 4000", name="ck_user_suggestion_decisions_note_length"),
        Index("ix_user_suggestion_decisions_suggestion", "suggestion_id", "id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    suggestion_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    action: Mapped[str] = mapped_column(String(8), nullable=False)
    from_status: Mapped[str] = mapped_column(String(16), nullable=False)
    to_status: Mapped[str] = mapped_column(String(16), nullable=False)
    reason_code: Mapped[Optional[str]] = mapped_column(String(16))
    note: Mapped[Optional[str]] = mapped_column(Text)
    row_version_before: Mapped[int] = mapped_column(Integer, nullable=False)
    actor_code: Mapped[str] = mapped_column(String(8), nullable=False)
    actor_user_id: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"))
    request_id: Mapped[Optional[str]] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
