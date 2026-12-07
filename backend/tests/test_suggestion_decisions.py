"""SR-1: the owner's decisions on reader suggestions (docs/SUGGESTION_REVIEW_SCREEN_PLAN.md).

Synthetic data only; every text is a placeholder. Database tests run inside a transaction that is rolled back."""
from __future__ import annotations

import sys
import unittest
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_ROOT))

from sqlalchemy import func, select, text  # noqa: E402
from sqlalchemy.exc import DBAPIError, IntegrityError  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from database import get_database_engine  # noqa: E402
from models import AuditEvent, OwnerAction, UserSuggestionDecision, UserTranslationSuggestion  # noqa: E402
from owner_review import suggestion_machine as machine  # noqa: E402
from owner_review import writes  # noqa: E402
from owner_review.suggestion_repository import (  # noqa: E402
    IDEMPOTENCY_ACTION, IllegalSuggestionTransition, InvalidSuggestionDecision, SuggestionConflict,
    SuggestionReviewRepository, UnknownSuggestion,
)

MARKER = "PLANTED-MARKER-zq7"
OWNER = "O01"


class MachineTests(unittest.TestCase):
    ALLOWED = {
        ("accept", "pending"): "accepted", ("accept", "deferred"): "accepted",
        ("reject", "pending"): "rejected", ("reject", "deferred"): "rejected",
        ("defer", "pending"): "deferred",
        ("reopen", "accepted"): "pending", ("reopen", "rejected"): "pending", ("reopen", "deferred"): "pending",
    }

    def test_every_pair_of_action_and_state(self) -> None:
        for action in machine.ACTIONS:
            for status in machine.STATUSES:
                with self.subTest(action=action, status=status):
                    if action == "remove":
                        self.assertIsNone(machine.transition(action, status))
                    elif (action, status) in self.ALLOWED:
                        self.assertEqual(machine.transition(action, status), self.ALLOWED[(action, status)])
                    else:
                        with self.assertRaises(IllegalSuggestionTransition):
                            machine.transition(action, status)

    def test_unknown_names_are_refused(self) -> None:
        for args in (("publish", "pending"), ("accept", "published"), ("approve", "pending")):
            with self.subTest(args), self.assertRaises(IllegalSuggestionTransition):
                machine.transition(*args)

    def test_reasons(self) -> None:
        self.assertEqual(machine.check_reason("accept", None, None), (None, None))
        self.assertEqual(machine.check_reason("accept", None, "  fine  "), (None, "fine"))
        self.assertEqual(machine.check_reason("reject", "wrong", None), ("wrong", None))
        self.assertEqual(machine.check_reason("defer", "later", "x"), ("later", "x"))
        self.assertEqual(machine.check_reason("reject", "other", "because"), ("other", "because"))
        for bad in (("reject", None, None), ("reject", "later", None), ("defer", "spam", None), ("reject", "other", None),
                    ("reject", "other", "  \x00 "), ("accept", "wrong", None), ("reopen", "later", None), ("remove", None, "a note"),
                    ("remove", "wrong", None), ("defer", "bogus", "n"), ("accept", None, "x" * 4001)):
            with self.subTest(bad), self.assertRaises(InvalidSuggestionDecision):
                machine.check_reason(*bad)

    def test_the_machine_never_touches_the_readers_text(self) -> None:
        source = (BACKEND_ROOT / "owner_review" / "suggestion_machine.py").read_text()
        for name in ("source_text", "output_text", "proposed_text"):
            self.assertNotIn(name, source)


class DbCase(unittest.TestCase):
    def setUp(self) -> None:
        engine = get_database_engine()
        if engine is None:
            self.skipTest("application database is not configured")
        self.connection = engine.connect()
        self.transaction = self.connection.begin()
        self.session = Session(bind=self.connection, join_transaction_mode="create_savepoint")
        if self.session.scalar(select(func.count()).select_from(UserTranslationSuggestion)):
            self.skipTest("the suggestion queue already holds rows")
        self.repo = SuggestionReviewRepository(self.session, owner_code=OWNER)

    def tearDown(self) -> None:
        self.session.close()
        self.transaction.rollback()
        self.connection.close()

    def make(self, index: int = 0, **extra) -> UserTranslationSuggestion:
        row = UserTranslationSuggestion(
            content_hash=f"{index:064d}", kind="edit", direction="en-ctd", source_text=f"source {MARKER} {index}",
            output_text=f"output {MARKER}", proposed_text=f"proposal {MARKER}", system="m", system_version="v", **extra)
        self.session.add(row)
        self.session.flush()
        return row

    def count(self, model) -> int:
        return self.session.scalar(select(func.count()).select_from(model))


class DecisionTests(DbCase):
    def test_accept_moves_the_state_and_writes_history_and_audit(self) -> None:
        row = self.make()
        state = self.repo.decide(row.id, "accept", expected_row_version=1, note="good wording", request_id="req-1")
        self.assertEqual((state.status, state.row_version), ("accepted", 2))
        self.session.refresh(row)
        self.assertEqual((row.review_status, row.row_version, row.decision_note), ("accepted", 2, "good wording"))
        self.assertIsNotNone(row.decided_at)
        self.assertEqual(self.repo.history(row.id), [{"action": "accept", "from": "pending", "to": "accepted", "reason_code": None,
                                                      "note": "good wording", "actor_code": OWNER, "at": self.repo.history(row.id)[0]["at"]}])
        audit = self.session.scalars(select(AuditEvent).where(AuditEvent.action == "suggestion.decided")).one()
        self.assertEqual(audit.target_id, str(row.id))
        self.assertEqual(audit.event_data, {"decision": "accept", "from": "pending", "to": "accepted", "reason_code": None, "row_version_before": 1})

    def test_reject_and_defer_need_a_reason_and_keep_it(self) -> None:
        row = self.make()
        with self.assertRaises(InvalidSuggestionDecision):
            self.repo.decide(row.id, "reject", expected_row_version=1)
        self.assertEqual((self.repo.state(row.id).status, self.count(UserSuggestionDecision)), ("pending", 0))
        self.repo.decide(row.id, "defer", expected_row_version=1, reason_code="needs_source")
        state = self.repo.decide(row.id, "reject", expected_row_version=2, reason_code="not_tedim", note="dialect")
        self.assertEqual((state.status, state.row_version), ("rejected", 3))
        self.session.refresh(row)
        self.assertEqual((row.decision_reason_code, row.decision_note), ("not_tedim", "dialect"))

    def test_a_decided_item_must_be_reopened_first_and_reopening_clears_the_current_reason_but_keeps_the_history(self) -> None:
        row = self.make()
        self.repo.decide(row.id, "reject", expected_row_version=1, reason_code="spam")
        with self.assertRaises(IllegalSuggestionTransition):
            self.repo.decide(row.id, "accept", expected_row_version=2)
        self.assertEqual(self.repo.state(row.id).row_version, 2, "a refused decision changes nothing")
        self.repo.decide(row.id, "reopen", expected_row_version=2)
        self.session.refresh(row)
        self.assertEqual((row.review_status, row.decided_at, row.decision_reason_code, row.decision_note), ("pending", None, None, None))
        self.repo.decide(row.id, "accept", expected_row_version=3)
        self.assertEqual([h["action"] for h in self.repo.history(row.id)], ["reject", "reopen", "accept"])
        self.assertEqual(self.repo.history(row.id)[0]["reason_code"], "spam")

    def test_a_stale_version_is_a_conflict_that_names_the_current_state_and_writes_nothing(self) -> None:
        row = self.make()
        self.repo.decide(row.id, "defer", expected_row_version=1, reason_code="later")
        with self.assertRaises(SuggestionConflict) as caught:
            self.repo.decide(row.id, "accept", expected_row_version=1)
        self.assertEqual((caught.exception.current_row_version, caught.exception.current_status), (2, "deferred"))
        self.assertNotIn(MARKER, str(caught.exception))
        self.assertEqual(self.count(UserSuggestionDecision), 1)

    def test_the_readers_text_is_never_changed_by_a_decision(self) -> None:
        row = self.make()
        before = (row.content_hash, row.source_text, row.output_text, row.proposed_text, row.system, row.created_at, row.origin, row.excluded_from_training)
        self.repo.decide(row.id, "accept", expected_row_version=1)
        self.repo.decide(row.id, "reopen", expected_row_version=2)
        self.repo.decide(row.id, "reject", expected_row_version=3, reason_code="wrong")
        self.session.refresh(row)
        self.assertEqual(before, (row.content_hash, row.source_text, row.output_text, row.proposed_text, row.system, row.created_at, row.origin, row.excluded_from_training))

    def test_remove_deletes_the_text_for_good_and_leaves_a_line_with_no_text(self) -> None:
        row = self.make()
        identifier = row.id
        with self.assertRaises(InvalidSuggestionDecision):
            self.repo.decide(identifier, "remove", expected_row_version=1, note="mentions someone")
        state = self.repo.decide(identifier, "remove", expected_row_version=1, request_id="req-9")
        self.assertEqual(state.status, "removed")
        self.assertEqual(self.count(UserTranslationSuggestion), 0)
        with self.assertRaises(UnknownSuggestion):
            self.repo.state(identifier)
        with self.assertRaises(UnknownSuggestion):
            self.repo.decide(identifier, "accept", expected_row_version=1)
        line = self.repo.history(identifier)
        self.assertEqual([(h["action"], h["to"], h["note"]) for h in line], [("remove", "removed", None)])
        # Nothing of the reader's text is anywhere that survives the removal.
        everything = " ".join(str(r) for table in ("user_suggestion_decisions", "audit_events", "owner_actions")
                              for r in self.session.execute(text(f"SELECT * FROM {table}")).all())
        self.assertNotIn(MARKER, everything)

    def test_unknown_suggestions_are_refused(self) -> None:
        from uuid import uuid4
        with self.assertRaises(UnknownSuggestion):
            self.repo.decide(uuid4(), "accept", expected_row_version=1)

    def test_no_text_reaches_the_history_the_audit_log_or_an_error(self) -> None:
        row = self.make()
        for action, kwargs in (("defer", {"reason_code": "later"}), ("accept", {}), ("reopen", {}), ("reject", {"reason_code": "wrong"})):
            version = self.repo.state(row.id).row_version
            self.repo.decide(row.id, action, expected_row_version=version, **kwargs)
        rows = [str(r) for table in ("user_suggestion_decisions", "audit_events") for r in self.session.execute(text(f"SELECT * FROM {table}")).all()]
        self.assertTrue(rows)
        self.assertNotIn(MARKER, " ".join(rows))


class HistoryTests(DbCase):
    def decided(self):
        row = self.make()
        self.repo.decide(row.id, "accept", expected_row_version=1)
        return row

    def test_the_history_cannot_be_edited_deleted_or_truncated(self) -> None:
        self.decided()
        for statement in ("UPDATE user_suggestion_decisions SET note = 'x'", "DELETE FROM user_suggestion_decisions",
                          "TRUNCATE user_suggestion_decisions"):
            with self.subTest(statement), self.assertRaises(DBAPIError) as caught:
                with self.session.begin_nested():
                    self.session.execute(text(statement))
            self.assertIn("append-only", str(caught.exception.orig))
        self.assertEqual(self.count(UserSuggestionDecision), 1)

    def test_the_database_refuses_history_lines_that_break_the_rules(self) -> None:
        row = self.make()
        base = dict(suggestion_id=row.id, action="accept", from_status="pending", to_status="accepted", row_version_before=1, actor_code=OWNER)
        for name, change in (("reject without a reason", dict(action="reject", to_status="rejected")),
                             ("accept with a reason", dict(reason_code="wrong")),
                             ("remove with a note", dict(action="remove", to_status="removed", note="x")),
                             ("unknown action", dict(action="publish")), ("unknown state", dict(to_status="published")),
                             ("empty note", dict(note=""))):
            with self.subTest(name), self.assertRaises(IntegrityError):
                with self.session.begin_nested():
                    self.session.add(UserSuggestionDecision(**{**base, **change}))
                    self.session.flush()

    def test_the_suggestion_table_refuses_inconsistent_decision_fields(self) -> None:
        for name, change in (("pending with a time", dict(decided_at=func.now())), ("decided with no time", dict(review_status="accepted")),
                             ("bad reason code", dict(decision_reason_code="because")), ("version zero", dict(row_version=0)),
                             ("empty note", dict(decision_note=""))):
            with self.subTest(name), self.assertRaises(IntegrityError):
                with self.session.begin_nested():
                    self.session.add(UserTranslationSuggestion(
                        content_hash=f"{abs(hash(name)) % 10**12:064d}", kind="good", direction="en-ctd", source_text="s", output_text="o", **change))
                    self.session.flush()


class IdempotencyTests(DbCase):
    def test_a_repeated_request_is_replayed_and_not_applied_twice(self) -> None:
        row = self.make()
        key = "key-" + "a" * 20
        payload = {"action": "accept", "expected_row_version": 1}

        def perform():
            state = self.repo.decide(row.id, "accept", expected_row_version=1)
            return {"suggestion_id": state.id, "status": state.status, "row_version": state.row_version}

        first, replayed = writes.run_once(self.session, key=key, user_id=None, action=IDEMPOTENCY_ACTION["accept"], target_id=str(row.id),
                                          payload=payload, perform=perform)
        again, replayed_again = writes.run_once(self.session, key=key, user_id=None, action=IDEMPOTENCY_ACTION["accept"], target_id=str(row.id),
                                                payload=payload, perform=lambda: self.fail("must not run again"))
        self.assertEqual((replayed, replayed_again, again), (False, True, first))
        self.assertEqual(self.count(UserSuggestionDecision), 1)
        with self.assertRaises(writes.KeyReused):
            writes.run_once(self.session, key=key, user_id=None, action=IDEMPOTENCY_ACTION["accept"], target_id=str(row.id),
                            payload={"action": "reject"}, perform=perform)
        self.assertNotIn(MARKER, str(self.session.scalars(select(OwnerAction.outcome)).all()))

    def test_every_decision_has_an_idempotency_action_and_the_table_knows_only_those(self) -> None:
        self.assertEqual(set(IDEMPOTENCY_ACTION), set(machine.ACTIONS))
        for action in IDEMPOTENCY_ACTION.values():
            self.assertLessEqual(len(action), 24)
        row = self.make()
        with self.assertRaises(IntegrityError):
            with self.session.begin_nested():
                self.session.add(OwnerAction(key="key-" + "b" * 20, action="suggestion_publish", target_id=str(row.id), payload_hash="0" * 64, outcome={}))
                self.session.flush()


if __name__ == "__main__":
    unittest.main()
