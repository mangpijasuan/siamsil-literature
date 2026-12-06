from __future__ import annotations

import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import Boolean, CheckConstraint, DateTime, Index, String, Text, func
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
