"""User feedback on experimental translations, for the owner's review

Revision ID: 20261207_0010
Revises: 20261206_0009
Create Date: 2026-12-07

One table for "Good" marks and suggested edits sent from Siamsil Translate. Every row is `user_submitted`, starts
`pending`, and is excluded from training by a check. It is a review queue, not data: nothing here is added to the
dictionary or corpus. Additive: no existing row changes. Downgrade drops the table and the suggestions in it.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "20261207_0010"
down_revision: Union[str, None] = "20261206_0009"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "user_translation_suggestions",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("content_hash", sa.String(64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.Column("origin", sa.String(16), server_default="user_submitted", nullable=False),
        sa.Column("kind", sa.String(8), nullable=False),
        sa.Column("direction", sa.String(8), nullable=False),
        sa.Column("source_text", sa.Text(), nullable=False),
        sa.Column("output_text", sa.Text(), nullable=False),
        sa.Column("proposed_text", sa.Text(), nullable=True),
        sa.Column("system", sa.String(200), nullable=True),
        sa.Column("system_version", sa.String(80), nullable=True),
        sa.Column("review_status", sa.String(16), server_default="pending", nullable=False),
        sa.Column("excluded_from_training", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.CheckConstraint("origin = 'user_submitted'", name="ck_user_suggestions_origin"),
        sa.CheckConstraint("excluded_from_training IS TRUE", name="ck_user_suggestions_no_training"),
        sa.CheckConstraint("kind IN ('good', 'edit')", name="ck_user_suggestions_kind"),
        sa.CheckConstraint("direction IN ('en-ctd', 'ctd-en')", name="ck_user_suggestions_direction"),
        sa.CheckConstraint("review_status IN ('pending', 'accepted', 'rejected', 'deferred')", name="ck_user_suggestions_status"),
        sa.CheckConstraint("(kind = 'edit') = (proposed_text IS NOT NULL)", name="ck_user_suggestions_edit_has_text"),
        sa.CheckConstraint("char_length(source_text) BETWEEN 1 AND 500", name="ck_user_suggestions_source_length"),
        sa.CheckConstraint("char_length(output_text) BETWEEN 1 AND 2000", name="ck_user_suggestions_output_length"),
        sa.CheckConstraint("proposed_text IS NULL OR char_length(proposed_text) BETWEEN 1 AND 2000", name="ck_user_suggestions_proposed_length"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("content_hash"),
    )
    op.create_index("ix_user_suggestions_queue", "user_translation_suggestions", ["review_status", "created_at"])


def downgrade() -> None:
    op.drop_index("ix_user_suggestions_queue", table_name="user_translation_suggestions")
    op.drop_table("user_translation_suggestions")
