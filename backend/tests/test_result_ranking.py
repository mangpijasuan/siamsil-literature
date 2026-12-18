"""Merged results put human-approved content first (docs/IMPLEMENTATION_ROADMAP.md, Release 1). Placeholder text only."""
from __future__ import annotations

import sys
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

from fastapi.testclient import TestClient

BACKEND_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_ROOT))

from main import app  # type: ignore  # noqa: E402
from services.result_ranking import approved_first, review_tier  # type: ignore  # noqa: E402

PERMS = {"rights_source": None, "external_llm": False, "commercial_inference": False}


def pair(pid: int, english: str, verified: bool, exact: bool = False) -> dict:
    return {"id": pid, "source": "parallel_corpus", "english": english, "zomi": f"placeholder {pid}", "verified": verified,
            "exact": exact, "label": "fixture", "quality_score": 1.0, "quality_flags": [], "model": "fixture",
            "permissions": PERMS}


class TierTests(unittest.TestCase):
    def test_three_tiers(self) -> None:
        self.assertEqual(review_tier({"source": "dictionary", "verified": True, "flagged": False}), 0)
        self.assertEqual(review_tier({"source": "parallel_corpus", "verified": True}), 0, "reviewer-approved pair")
        self.assertEqual(review_tier({"source": "daily_use", "verified": True}), 0)
        self.assertEqual(review_tier({"source": "dictionary", "verified": True, "flagged": True}), 1, "flagged is not approved")
        self.assertEqual(review_tier({"source": "dictionary", "verified": False}), 1)
        self.assertEqual(review_tier({"source": "bible", "verified": False}), 1)
        self.assertEqual(review_tier({"source": "parallel_corpus", "verified": False}), 2)
        self.assertEqual(review_tier({"type": "parallel_corpus", "verified": False}, source_key="type"), 2)

    def test_order_within_a_tier_is_kept(self) -> None:
        items = [{"n": 1, "source": "parallel_corpus"}, {"n": 2, "source": "bible"}, {"n": 3, "source": "parallel_corpus"},
                 {"n": 4, "source": "dictionary", "verified": True}, {"n": 5, "source": "bible"}]
        self.assertEqual([item["n"] for item in approved_first(items)], [4, 2, 5, 1, 3])


class MergedEndpointTests(unittest.TestCase):
    def engine(self, dictionary: list[dict], corpus: list[dict]) -> Mock:
        engine = Mock(available=True)
        engine.search_dictionary.return_value = dictionary
        engine.search_parallel.return_value = corpus
        engine.release.return_value = "v2"
        return engine

    def test_translate_search_puts_an_approved_sentence_above_an_unreviewed_exact_match(self) -> None:
        corpus = [pair(1, "good morning", verified=False, exact=True), pair(2, "good morning friend", verified=True)]
        store = Mock()
        store.search_translate.return_value = []
        with patch("routers.translate.get_engine", return_value=self.engine([], corpus)), \
                patch("routers.translate.get_store", return_value=store), \
                patch("routers.translate.BibleLookup") as lookup:
            lookup.return_value.search_side.return_value = []
            body = TestClient(app).get("/api/v1/translate/search", params={"q": "good morning"}).json()
        self.assertEqual([item["id"] for item in body["results"]], [2, 1])
        self.assertEqual([item["verified"] for item in body["results"]], [True, False], "labels are unchanged")

    def test_search_orders_sentences_approved_first(self) -> None:
        corpus = [pair(1, "a", False), pair(2, "b", True), pair(3, "c", False)]
        versions = Mock(available=False)
        store = Mock()
        store.search_bible.return_value = []
        with patch("routers.search.get_engine", return_value=self.engine([], corpus)), \
                patch("routers.search.get_store", return_value=store), \
                patch("routers.search.get_bible_versions", return_value=versions):
            body = TestClient(app).get("/api/v1/search", params={"q": "x"}).json()
        self.assertEqual([item["id"] for item in body["translations"]], [2, 1, 3])

    def test_si_keeps_each_sentences_own_review_status_and_says_so(self) -> None:
        corpus = [pair(1, "a", False), pair(2, "b", True)]
        with patch("routers.ai.get_engine", return_value=self.engine([], corpus)), \
                patch("routers.ai.BibleLookup") as lookup:
            lookup.return_value.passage.return_value = (None, [])
            body = TestClient(app).post("/api/v1/ai/ask", json={"message": "a b"}).json()
        self.assertEqual([(s["english"], s["verified"]) for s in body["sources"]], [("b", True), ("a", False)])
        self.assertIn("only those marked approved were checked by Zomi reviewers", body["answer"])
        self.assertEqual(body["confidence"], "medium")


if __name__ == "__main__":
    unittest.main()
