"""Owner decisions on reader suggestions (SR-1)

Revision ID: 20261207_0011
Revises: 20261207_0010
Create Date: 2026-12-07

docs/SUGGESTION_REVIEW_SCREEN_PLAN.md, section 4. Adds the decision fields to user_translation_suggestions, an append-only
history of decisions that never holds the reader's text, and widens owner_actions so a repeated owner request on a suggestion
is replayed instead of applied twice. Additive for data; no existing row changes.

Downgrade drops the history and the decision fields, and narrows owner_actions again. It refuses (by a constraint) if any
suggestion action has already been recorded there, so it cannot silently lose the replay record of a decision.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "20261207_0011"
down_revision: Union[str, None] = "20261207_0010"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

OLD_ACTIONS = "'approve', 'reject', 'defer', 'edit_sense', 'edit_entry'"
NEW_ACTIONS = OLD_ACTIONS + ", 'suggestion_accept', 'suggestion_reject', 'suggestion_defer', 'suggestion_reopen', 'suggestion_remove'"
REASONS = "'wrong', 'not_tedim', 'unclear', 'spam', 'duplicate', 'needs_source', 'needs_discussion', 'later', 'other'"


def upgrade() -> None:
    op.add_column("user_translation_suggestions", sa.Column("row_version", sa.Integer(), server_default="1", nullable=False))
    op.add_column("user_translation_suggestions", sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("user_translation_suggestions", sa.Column("decision_reason_code", sa.String(16), nullable=True))
    op.add_column("user_translation_suggestions", sa.Column("decision_note", sa.Text(), nullable=True))
    op.create_check_constraint("ck_user_suggestions_row_version", "user_translation_suggestions", "row_version >= 1")
    op.create_check_constraint("ck_user_suggestions_decided_at", "user_translation_suggestions", "(review_status = 'pending') = (decided_at IS NULL)")
    op.create_check_constraint("ck_user_suggestions_reason_code", "user_translation_suggestions", f"decision_reason_code IS NULL OR decision_reason_code IN ({REASONS})")
    op.create_check_constraint("ck_user_suggestions_note_length", "user_translation_suggestions", "decision_note IS NULL OR char_length(decision_note) BETWEEN 1 AND 4000")

    op.create_table(
        "user_suggestion_decisions",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("suggestion_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("action", sa.String(8), nullable=False),
        sa.Column("from_status", sa.String(16), nullable=False),
        sa.Column("to_status", sa.String(16), nullable=False),
        sa.Column("reason_code", sa.String(16), nullable=True),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("row_version_before", sa.Integer(), nullable=False),
        sa.Column("actor_code", sa.String(8), nullable=False),
        sa.Column("actor_user_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("request_id", sa.String(64), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.CheckConstraint("action IN ('accept', 'reject', 'defer', 'reopen', 'remove')", name="ck_user_suggestion_decisions_action"),
        sa.CheckConstraint("from_status IN ('pending', 'accepted', 'rejected', 'deferred')", name="ck_user_suggestion_decisions_from"),
        sa.CheckConstraint("to_status IN ('pending', 'accepted', 'rejected', 'deferred', 'removed')", name="ck_user_suggestion_decisions_to"),
        sa.CheckConstraint("(action IN ('reject', 'defer')) = (reason_code IS NOT NULL)", name="ck_user_suggestion_decisions_reason"),
        sa.CheckConstraint("action <> 'remove' OR note IS NULL", name="ck_user_suggestion_decisions_remove_no_note"),
        sa.CheckConstraint("note IS NULL OR char_length(note) BETWEEN 1 AND 4000", name="ck_user_suggestion_decisions_note_length"),
        sa.ForeignKeyConstraint(["actor_user_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_user_suggestion_decisions_suggestion", "user_suggestion_decisions", ["suggestion_id", "id"])
    op.execute("CREATE TRIGGER user_suggestion_decisions_append_only BEFORE UPDATE OR DELETE ON user_suggestion_decisions "
               "FOR EACH ROW EXECUTE FUNCTION history_guard()")
    op.execute("CREATE TRIGGER user_suggestion_decisions_no_truncate BEFORE TRUNCATE ON user_suggestion_decisions "
               "FOR EACH STATEMENT EXECUTE FUNCTION append_only_guard()")

    op.alter_column("owner_actions", "action", existing_type=sa.String(16), type_=sa.String(24), existing_nullable=False)
    op.alter_column("owner_actions", "target_id", existing_type=sa.String(16), type_=sa.String(40), existing_nullable=False)
    op.drop_constraint("ck_owner_actions_action", "owner_actions", type_="check")
    op.create_check_constraint("ck_owner_actions_action", "owner_actions", f"action IN ({NEW_ACTIONS})")


def downgrade() -> None:
    op.drop_constraint("ck_owner_actions_action", "owner_actions", type_="check")
    op.create_check_constraint("ck_owner_actions_action", "owner_actions", f"action IN ({OLD_ACTIONS})")
    op.alter_column("owner_actions", "target_id", existing_type=sa.String(40), type_=sa.String(16), existing_nullable=False)
    op.alter_column("owner_actions", "action", existing_type=sa.String(24), type_=sa.String(16), existing_nullable=False)

    op.execute("DROP TRIGGER IF EXISTS user_suggestion_decisions_no_truncate ON user_suggestion_decisions")
    op.execute("DROP TRIGGER IF EXISTS user_suggestion_decisions_append_only ON user_suggestion_decisions")
    op.drop_index("ix_user_suggestion_decisions_suggestion", table_name="user_suggestion_decisions")
    op.drop_table("user_suggestion_decisions")

    for name in ("ck_user_suggestions_note_length", "ck_user_suggestions_reason_code", "ck_user_suggestions_decided_at", "ck_user_suggestions_row_version"):
        op.drop_constraint(name, "user_translation_suggestions", type_="check")
    for column in ("decision_note", "decision_reason_code", "decided_at", "row_version"):
        op.drop_column("user_translation_suggestions", column)
