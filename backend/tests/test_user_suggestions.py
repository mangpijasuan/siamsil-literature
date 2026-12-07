"""Reader feedback on experimental translations (user_submitted) and the owner's read-only view of it.

Synthetic data only: every string is a placeholder, never Zomi language data. Database tests run inside a transaction
that is rolled back."""
from __future__ import annotations

import os
import sys
import unittest
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch
from uuid import uuid4

BACKEND_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_ROOT))

from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import func, select, text  # noqa: E402
from sqlalchemy.exc import IntegrityError  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from database import get_database_engine  # noqa: E402
from http_contract import install_http_contract  # noqa: E402
from identity.dependencies import get_current_user  # noqa: E402
from identity.schemas import OWNER_ROLE, AuthenticatedUser  # noqa: E402
from models import UserTranslationSuggestion  # noqa: E402
from owner_review import PRIVACY_HEADERS  # noqa: E402
from owner_review import suggestions as owner_suggestions  # noqa: E402
from rate_limit import limiter  # noqa: E402
from routers import translate as translate_router  # noqa: E402
from services import user_suggestions  # noqa: E402
from settings import get_settings  # noqa: E402

MARKER = "PLANTED-MARKER-zq7"
PINNED = "owner-subject-synthetic"
ISSUER = "https://issuer.example"
OWNER_ENV = {
    "SIAMSIL_OWNER_REVIEW_ENABLED": "true", "SIAMSIL_OWNER_OIDC_SUBJECT": PINNED, "SIAMSIL_OWNER_CURSOR_SECRET": "x" * 40,
    "SIAMSIL_OIDC_ENABLED": "true", "SIAMSIL_OIDC_ISSUER": ISSUER, "SIAMSIL_OIDC_AUDIENCE": "siamsil",
    "SIAMSIL_OIDC_JWKS_URL": "https://issuer.example/jwks",
}
GOOD = {"kind": "good", "direction": "en-ctd", "source_text": f"source {MARKER}", "output_text": "ZOMI_PLACEHOLDER_1",
        "system": "everyday-v1", "system_version": "2026-10-19"}
EDIT = {**GOOD, "kind": "edit", "proposed_text": "ZOMI_PLACEHOLDER_2"}


def owner_user(roles=(OWNER_ROLE,), subject=PINNED):
    return AuthenticatedUser(user_id=uuid4(), issuer=ISSUER, subject=subject, email=None, display_name="T", locale="en", roles=frozenset(roles))


@contextmanager
def owner_settings():
    database = {} if os.environ.get("SIAMSIL_DATABASE_URL") else {"SIAMSIL_DATABASE_URL": "postgresql+psycopg://u:p@127.0.0.1:1/none"}
    with patch.dict(os.environ, {**OWNER_ENV, **database}):
        get_settings.cache_clear()
        yield
    get_settings.cache_clear()


class CleaningTests(unittest.TestCase):
    def test_text_is_normalised_trimmed_and_stripped_of_control_characters(self) -> None:
        self.assertEqual(user_suggestions.clean("  é\x00\x07x  ", 50), "éx")
        self.assertIsNone(user_suggestions.clean("  \x00 ", 50))
        self.assertIsNone(user_suggestions.clean(None, 50))
        with self.assertRaises(user_suggestions.SuggestionRejected):
            user_suggestions.clean("x" * 51, 50)

    def test_the_hash_is_stable_and_depends_on_every_part(self) -> None:
        base = ("edit", "en-ctd", "a", "b", "c", "m")
        digest = user_suggestions.content_hash(*base)
        self.assertEqual(digest, user_suggestions.content_hash(*base))
        for index in range(len(base)):
            changed = list(base)
            changed[index] = changed[index] + "x"
            self.assertNotEqual(digest, user_suggestions.content_hash(*changed), index)

    def test_the_table_cannot_hold_anything_but_user_submitted_and_no_training(self) -> None:
        checks = {c.name for c in UserTranslationSuggestion.__table__.constraints if c.name}
        self.assertIn("ck_user_suggestions_origin", checks)
        self.assertIn("ck_user_suggestions_no_training", checks)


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
        limiter._counts.clear()

    def tearDown(self) -> None:
        self.session.close()
        self.transaction.rollback()
        self.connection.close()


class RecordTests(DbCase):
    def record(self, **overrides):
        args = dict(kind="edit", direction="en-ctd", source_text="src", output_text="out", proposed_text="new", system="m", system_version="v1")
        args.update(overrides)
        return user_suggestions.record(self.session, **args)

    def test_an_edit_is_stored_pending_user_submitted_and_excluded_from_training(self) -> None:
        stored = self.record()
        self.assertFalse(stored.duplicate)
        row = self.session.scalar(select(UserTranslationSuggestion))
        self.assertEqual((row.origin, row.review_status, row.kind, row.excluded_from_training), ("user_submitted", "pending", "edit", True))
        self.assertEqual((row.source_text, row.output_text, row.proposed_text, row.system, row.system_version), ("src", "out", "new", "m", "v1"))
        self.assertIsNotNone(row.created_at)

    def test_the_same_feedback_twice_is_one_row(self) -> None:
        first, second = self.record(), self.record()
        self.assertFalse(first.duplicate)
        self.assertTrue(second.duplicate)
        self.assertEqual(first.id, second.id)
        self.assertEqual(self.session.scalar(select(func.count()).select_from(UserTranslationSuggestion)), 1)

    def test_a_good_mark_carries_no_edit_and_an_edit_must_change_the_text(self) -> None:
        self.assertFalse(self.record(kind="good", proposed_text=None).duplicate)
        for bad in (dict(kind="good", proposed_text="x"), dict(kind="edit", proposed_text=None), dict(kind="edit", proposed_text="out"),
                    dict(kind="edit", proposed_text="  \x00 "), dict(source_text="  "), dict(output_text=""), dict(source_text="x" * 501)):
            with self.subTest(bad), self.assertRaises(user_suggestions.SuggestionRejected):
                self.record(**bad)

    def test_a_full_queue_refuses_new_feedback_but_still_recognises_old(self) -> None:
        self.record()
        with patch.object(user_suggestions, "MAX_PENDING", 1):
            with self.assertRaises(user_suggestions.QueueFull):
                self.record(proposed_text="different")
            self.assertTrue(self.record().duplicate)

    def test_the_database_itself_refuses_a_row_that_breaks_the_rules(self) -> None:
        base = dict(content_hash="a" * 64, kind="good", direction="en-ctd", source_text="s", output_text="o")
        for name, change in (("origin", dict(origin="staff")), ("training", dict(excluded_from_training=False)),
                             ("edit without text", dict(kind="edit")), ("good with text", dict(proposed_text="x")),
                             ("status", dict(review_status="approved")), ("direction", dict(direction="xx-yy"))):
            with self.subTest(name), self.assertRaises(IntegrityError):
                with self.session.begin_nested():
                    self.session.add(UserTranslationSuggestion(**{**base, **change}))
                    self.session.flush()


def feedback_app(session=None):
    app = FastAPI()
    install_http_contract(app)
    app.include_router(translate_router.router, prefix="/api/v1")
    if session is not None:
        app.dependency_overrides[translate_router.get_feedback_session] = lambda: session
    return app


class FeedbackApiTests(DbCase):
    def setUp(self) -> None:
        super().setUp()
        self.client = TestClient(feedback_app(self.session), raise_server_exceptions=False)

    def test_a_valid_edit_is_recorded_and_the_text_is_not_echoed(self) -> None:
        response = self.client.post("/api/v1/translate/feedback", json=EDIT)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "recorded", "duplicate": False, "origin": "user_submitted", "review_status": "pending"})
        self.assertNotIn(MARKER, response.text)
        again = self.client.post("/api/v1/translate/feedback", json=EDIT)
        self.assertTrue(again.json()["duplicate"])

    def test_bad_requests_are_refused_without_echoing_the_text(self) -> None:
        cases = [
            {**EDIT, "kind": "love"}, {**EDIT, "direction": "xx-yy"}, {**EDIT, "extra": 1}, {**EDIT, "proposed_text": EDIT["output_text"]},
            {**GOOD, "proposed_text": f"x {MARKER}"}, {**EDIT, "source_text": f"{MARKER}" + "x" * 501}, {**EDIT, "proposed_text": None},
            {"kind": "good"}, {**EDIT, "output_text": ""},
        ]
        for body in cases:
            with self.subTest(body=list(body.items())[:2]):
                response = self.client.post("/api/v1/translate/feedback", json=body)
                self.assertIn(response.status_code, (422,))
                self.assertNotIn(MARKER, response.text)

    def test_no_database_means_a_plain_unavailable_answer(self) -> None:
        client = TestClient(feedback_app(), raise_server_exceptions=False)
        with patch.object(translate_router, "get_session_factory", return_value=None):
            response = client.post("/api/v1/translate/feedback", json=GOOD)
        self.assertEqual(response.status_code, 503)
        self.assertNotIn(MARKER, response.text)

    def test_feedback_is_limited_per_address(self) -> None:
        with patch.dict(os.environ, {"SIAMSIL_RATE_LIMIT_PER_MINUTE": "120"}):
            get_settings.cache_clear()
            try:
                codes = [self.client.post("/api/v1/translate/feedback", json={**GOOD, "source_text": f"s{i}"}).status_code for i in range(12)]
            finally:
                get_settings.cache_clear()
        self.assertEqual(codes[:10], [200] * 10)
        self.assertEqual(codes[10:], [429, 429])

    def test_the_feedback_route_is_in_the_api_description_and_asks_for_nothing_personal(self) -> None:
        schema = feedback_app().openapi()
        post = schema["paths"]["/api/v1/translate/feedback"]["post"]
        self.assertTrue(post["summary"])
        fields = set(schema["components"]["schemas"]["FeedbackRequest"]["properties"])
        self.assertEqual(fields, {"kind", "direction", "source_text", "output_text", "proposed_text", "system", "system_version"})


def owner_app(session, who):
    app = FastAPI()
    install_http_contract(app)
    app.include_router(owner_suggestions.router, prefix="/api/v1")
    app.dependency_overrides[get_current_user] = lambda: who
    app.dependency_overrides[owner_suggestions.get_session] = lambda: session
    return app


class OwnerListTests(DbCase):
    def setUp(self) -> None:
        super().setUp()
        self.ctx = owner_settings()
        self.ctx.__enter__()
        now = datetime.now(timezone.utc)
        for index, (kind, status) in enumerate((("edit", "pending"), ("good", "pending"), ("edit", "rejected"))):
            self.session.add(UserTranslationSuggestion(
                content_hash=f"{index:064d}", kind=kind, direction="en-ctd", source_text=f"src {index}", output_text="out",
                proposed_text="new" if kind == "edit" else None, review_status=status, created_at=now - timedelta(minutes=index),
                decided_at=None if status == "pending" else now))
        self.session.flush()

    def tearDown(self) -> None:
        self.ctx.__exit__(None, None, None)
        super().tearDown()

    def test_only_the_owner_can_read_the_queue(self) -> None:
        for who in (owner_user(roles=()), owner_user(subject="someone-else")):
            client = TestClient(owner_app(self.session, who), raise_server_exceptions=False)
            self.assertEqual(client.get("/api/v1/owner/translation-suggestions").status_code, 403)

    def test_the_owner_sees_pending_items_with_counts_and_private_headers(self) -> None:
        client = TestClient(owner_app(self.session, owner_user()), raise_server_exceptions=False)
        response = client.get("/api/v1/owner/translation-suggestions")
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual([i["source_text"] for i in body["items"]], ["src 0", "src 1"])
        self.assertTrue(all(i["origin"] == "user_submitted" and i["excluded_from_training"] for i in body["items"]))
        self.assertEqual(body["counts"], {"pending": 2, "accepted": 0, "rejected": 1, "deferred": 0})
        for name, value in PRIVACY_HEADERS.items():
            self.assertEqual(response.headers.get(name), value, name)
        only_edits = client.get("/api/v1/owner/translation-suggestions", params={"kind": "edit"}).json()
        self.assertEqual(len(only_edits["items"]), 1)
        self.assertEqual(client.get("/api/v1/owner/translation-suggestions", params={"review_status": "bogus"}).status_code, 422)

    def test_the_route_is_not_in_the_public_api_description(self) -> None:
        schema = owner_app(self.session, owner_user()).openapi()
        self.assertFalse([p for p in schema["paths"] if "translation-suggestions" in p])
        from identity.dependencies import require_owner
        self.assertIn(require_owner, [d.dependency for d in owner_suggestions.router.dependencies])


if __name__ == "__main__":
    unittest.main()
