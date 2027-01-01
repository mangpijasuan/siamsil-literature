"""Phrases the project owner approved come first, are never called machine translation, and need the owner's approval."""
from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

from fastapi.testclient import TestClient

BACKEND_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_ROOT))

from main import app  # type: ignore  # noqa: E402
from services import owner_phrases  # type: ignore  # noqa: E402

GOOD = {"id": "x", "english": ["Synthetic phrase"], "zomi": ["ZOMI_A", "ZOMI_B"], "approved_by": "O01", "approved_on": "2027-01-01"}


class ListTests(unittest.TestCase):
    def read(self, *phrases: dict) -> list[dict]:
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "list.json"
            path.write_text(json.dumps({"phrases": list(phrases)}), encoding="utf-8")
            return owner_phrases.read(path)

    def test_the_real_list_is_valid(self) -> None:
        self.assertTrue(owner_phrases.read())

    def test_a_phrase_without_the_owners_approval_is_refused(self) -> None:
        for change in ({"approved_by": "R02"}, {"approved_by": ""}, {"approved_on": ""}, {"approved_on": "2027-02-31"}, {"zomi": []}, {"english": [" ! "]}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                self.read({**GOOD, **change})

    def test_the_same_english_may_not_be_listed_twice(self) -> None:
        with self.assertRaises(ValueError):
            self.read(GOOD, {**GOOD, "id": "y", "english": ["synthetic PHRASE!"]})

    def test_only_the_whole_phrase_matches(self) -> None:
        with patch.object(owner_phrases, "phrases", return_value=(GOOD,)):
            for text in ("Synthetic phrase", "  synthetic   PHRASE!! "):
                self.assertEqual([m["zomi"] for m in owner_phrases.matches(text, "en-ctd")], ["ZOMI_A", "ZOMI_B"], text)
            self.assertEqual(owner_phrases.matches("zomi_b.", "ctd-en"), [{"english": "Synthetic phrase", "zomi": "ZOMI_B"}])
            for text, direction in (("a synthetic phrase here", "en-ctd"), ("Synthetic phrase", "ctd-en"), ("ZOMI_A", "en-ctd"), ("?", None), ("synthetic, phrase", "en-ctd")):
                self.assertEqual(owner_phrases.matches(text, direction), [], (text, direction))


class BrokenListTests(unittest.TestCase):
    def test_a_broken_list_turns_the_phrases_off_and_nothing_else(self) -> None:
        owner_phrases.phrases.cache_clear()
        self.addCleanup(owner_phrases.phrases.cache_clear)
        for problem in (ValueError("bad"), FileNotFoundError("gone"), KeyError("phrases")):
            owner_phrases.phrases.cache_clear()
            with patch.object(owner_phrases, "read", side_effect=problem), self.assertLogs("siamsil.phrases", "ERROR"):
                self.assertEqual(owner_phrases.matches("Happy New Year", "en-ctd"), [])


class RouteTests(unittest.TestCase):
    def setUp(self) -> None:
        self.client = TestClient(app)

    def test_the_owners_wording_is_first_in_a_lookup(self) -> None:
        engine = Mock(available=True)
        engine.search_dictionary.return_value = []
        engine.search_parallel.return_value = []
        engine.release.return_value = "v"
        store = Mock()
        store.search_translate.return_value = [{"source": "daily_use", "english": "Happy New Year", "zomi": "OTHER", "verified": True}]
        with patch("routers.translate.get_engine", return_value=engine), patch("routers.translate.get_store", return_value=store):
            found = self.client.get("/api/v1/translate/search", params={"q": "happy new year!", "direction": "en-ctd"}).json()["results"]
            main = self.client.post("/api/v1/translate", json={"text": "Happy New Year"}).json()["primary"]
        self.assertEqual([item["zomi"] for item in found], ["Kum Thak Nuam", "A Nuam Kum Thak", "OTHER"])
        self.assertEqual((found[0]["source"], found[0]["verified"], found[0]["exact"]), ("owner_phrase", True, True))
        self.assertEqual(found[0]["permissions"], {"rights_source": None, "external_llm": False, "commercial_inference": False})
        self.assertEqual(main["zomi"], "Kum Thak Nuam")

    def test_the_model_is_not_asked_for_an_approved_phrase(self) -> None:
        model = Mock(version="1")
        model.name = "nllb"
        model.translate.return_value = "MACHINE"
        with patch("routers.translate.hosted_mt.status", return_value=None), \
                patch("routers.translate.experimental_mt.get_translator", return_value=model):
            approved = self.client.post("/api/v1/translate/experimental", json={"text": "Happy New Year."}).json()
            back = self.client.post("/api/v1/translate/experimental", json={"text": "Kum Thak Nuam", "direction": "ctd-en"}).json()
            model.translate.assert_not_called()
            other = self.client.post("/api/v1/translate/experimental", json={"text": "Where are you going?"}).json()
        self.assertEqual((approved["translation"], approved["experimental"], approved["label"]),
                         ("Kum Thak Nuam", False, "Approved by the project owner"))
        self.assertEqual(back["translation"], "Happy New Year")
        self.assertEqual((other["translation"], other["experimental"]), ("MACHINE", True))


if __name__ == "__main__":
    unittest.main()
