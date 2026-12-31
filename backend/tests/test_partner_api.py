"""Partner applications (for example ZomiGPT): result permissions from the rights register, and partner API keys.

docs/PARTNER_API.md. The permissions come from data/rights.json through services/rights.py; nothing here records or
changes a rights decision. Fixture text is placeholder text; no Zomi data is invented.
"""
from __future__ import annotations

import hashlib
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from pydantic import SecretStr

BACKEND_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_ROOT))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from main import app  # type: ignore  # noqa: E402
from rate_limit import limiter, rate_limited  # type: ignore  # noqa: E402
from services import source_rights  # type: ignore  # noqa: E402
from services.language_engine import LanguageEngine  # type: ignore  # noqa: E402
from settings import parse_partner_keys  # type: ignore  # noqa: E402
from test_translate_exact_lookup import build, serve_corpus  # type: ignore  # noqa: E402

DENY = {"external_llm": False, "commercial_inference": False}


class PermissionsFromTheRegisterTests(unittest.TestCase):
    """Against the real register, as the deployed API reads it."""

    def test_cleared_sources_say_so_and_uncleared_ones_do_not(self) -> None:
        self.assertEqual(source_rights.permissions("bible_web"), {"rights_source": "bible_web", "external_llm": True, "commercial_inference": True})
        self.assertTrue(source_rights.permissions("essential_3000")["external_llm"])
        for source in ("parallel_corpus", "zomi_standard_dictionary", "translation_master_50k", "bible_tdb", "daily_use_phrases"):
            self.assertEqual({k: v for k, v in source_rights.permissions(source).items() if k != "rights_source"}, DENY, source)

    def test_unknown_or_untraceable_sources_are_denied(self) -> None:
        self.assertEqual(source_rights.permissions(None), {"rights_source": None, **DENY})
        self.assertEqual(source_rights.permissions("no_such_source"), {"rights_source": "no_such_source", **DENY})
        self.assertEqual(source_rights.for_dictionary("Some other dictionary"), {"rights_source": None, **DENY})
        self.assertEqual(source_rights.for_result("translation_pair"), {"rights_source": None, **DENY})
        # SZSD v4 mixes layers with different rights in one label: judged as the release, not the best layer.
        self.assertEqual(source_rights.for_dictionary("Siamsil Zomi Standard Dictionary (SZSD v4)")["rights_source"], "szsd_75k_v4")
        self.assertFalse(source_rights.for_dictionary("Siamsil Zomi Standard Dictionary (SZSD v4)")["external_llm"])

    def test_dictionary_labels_map_to_register_sources(self) -> None:
        from services import rights  # type: ignore
        for label, source in source_rights.DICTIONARY_SOURCE_RIGHTS.items():
            self.assertIn(source, rights.sources(), f"{label} maps to {source}, which is not in data/rights.json")

    def test_a_verse_in_two_versions_is_allowed_only_as_far_as_both_are(self) -> None:
        web, tdb = source_rights.permissions("bible_web"), source_rights.permissions("bible_tdb")
        self.assertEqual(source_rights.combined([web, tdb]), {"rights_source": "bible_tdb+bible_web", **DENY})
        self.assertTrue(source_rights.combined([web])["external_llm"])
        self.assertEqual(source_rights.combined([]), {"rights_source": None, **DENY})


class PermissionsOnResultsTests(unittest.TestCase):
    def test_corpus_pairs_carry_permissions_per_pair(self) -> None:
        serve_corpus(self)
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        db = Path(tmp.name) / "language.sqlite"
        build(db, [(1, "good morning", "placeholder one")])
        results = LanguageEngine(db).search_parallel("good morning")
        self.assertTrue(results)
        for pair in results:
            self.assertEqual(set(pair["permissions"]), {"rights_source", "external_llm", "commercial_inference"})
            self.assertEqual(pair["permissions"]["rights_source"], "parallel_corpus")

    def test_translate_search_passes_dictionary_permissions_through(self) -> None:
        entry = {"english": "placeholder", "zomi": "placeholder", "definition": None, "definition_language": "en", "verified": True,
                 "verification_status": "verified", "flagged": False, "id": 7, "part_of_speech": "n",
                 "permissions": {"rights_source": "szsd_curated_modern", "external_llm": True, "commercial_inference": True}}
        engine = Mock(available=True)
        engine.search_dictionary.return_value = [entry]
        engine.search_parallel.return_value = []
        engine.release.return_value = "v2"
        store = Mock()
        store.search_translate.return_value = [{"source": "translation_pair", "english": "a", "zomi": "b"}]
        with patch("routers.translate.get_engine", return_value=engine), patch("routers.translate.get_store", return_value=store):
            body = TestClient(app).get("/api/v1/translate/search", params={"q": "placeholder"}).json()
        by_source = {item["source"]: item for item in body["results"]}
        self.assertTrue(by_source["dictionary"]["permissions"]["external_llm"])
        self.assertEqual(by_source["translation_pair"]["permissions"], {"rights_source": None, **DENY})

    def test_the_openapi_contract_documents_permissions(self) -> None:
        schema = app.openapi()["components"]["schemas"]
        self.assertIn("Permissions", schema)
        for model in ("DictionaryEntry", "TranslateMatch", "BibleVersionInfo", "AskSource"):
            self.assertIn("permissions", schema[model]["properties"], model)


KEY = "sk_siamsil_test-key"
ENTRY = f"zomigpt:{hashlib.sha256(KEY.encode()).hexdigest()}:3"


class PartnerKeyTests(unittest.TestCase):
    def setUp(self) -> None:
        limiter._counts.clear()
        self.addCleanup(limiter._counts.clear)

    def search(self, client: TestClient, headers: dict[str, str] | None = None, anonymous_limit: int = 1):
        settings = SimpleNamespace(rate_limit_per_minute=anonymous_limit, partner_keys=SecretStr(ENTRY))
        engine = Mock(available=True)
        engine.search_dictionary.return_value = []
        engine.search_parallel.return_value = []
        engine.release.return_value = "v2"
        store = Mock()
        store.search_translate.return_value = []
        with patch("rate_limit.get_settings", return_value=settings), patch("routers.translate.get_engine", return_value=engine), \
                patch("routers.translate.get_store", return_value=store):
            return client.get("/api/v1/translate/search", params={"q": "x"}, headers=headers or {})

    def test_a_partner_gets_its_own_allowance_instead_of_one_visitors(self) -> None:
        client = TestClient(app)
        partner = [self.search(client, {"X-Siamsil-Key": KEY}).status_code for _ in range(4)]
        self.assertEqual(partner, [200, 200, 200, 429], "the partner's own limit (3), not the anonymous one (1)")
        self.assertEqual([self.search(client).status_code for _ in range(2)], [200, 429], "visitors are unaffected")

    def test_an_unknown_key_is_refused(self) -> None:
        response = self.search(TestClient(app), {"X-Siamsil-Key": "sk_siamsil_wrong"})
        self.assertEqual(response.status_code, 401)

    def test_the_setting_holds_hashes_and_rejects_malformed_entries(self) -> None:
        self.assertEqual(parse_partner_keys(ENTRY), {hashlib.sha256(KEY.encode()).hexdigest(): ("zomigpt", 3)})
        self.assertEqual(parse_partner_keys(""), {})
        for bad in ("zomigpt:short:10", f"ZomiGPT:{'a' * 64}:10", f"zomigpt:{'a' * 64}:0", f"a:{'a' * 64}:1,a:{'b' * 64}:1", KEY):
            with self.assertRaises(ValueError, msg=bad):
                parse_partner_keys(bad)


class PartnerRouteCapTests(unittest.TestCase):
    """A route's own lower cap holds back visitors, not a partner holding an allowance the owner issued."""

    ENTRY_5 = f"zomigpt:{hashlib.sha256(KEY.encode()).hexdigest()}:5"

    def setUp(self) -> None:
        limiter._counts.clear()
        self.addCleanup(limiter._counts.clear)
        self.mini = FastAPI()

        @self.mini.get("/open", dependencies=[Depends(rate_limited("t_open", 2))])
        def open_route() -> dict:
            return {}

        @self.mini.get("/guarded", dependencies=[Depends(rate_limited("t_guarded", 2, cap_partners=True))])
        def guarded_route() -> dict:
            return {}

        self.client = TestClient(self.mini)

    def statuses(self, path: str, times: int, headers: dict[str, str] | None = None) -> list[int]:
        settings = SimpleNamespace(rate_limit_per_minute=100, partner_keys=SecretStr(self.ENTRY_5))
        with patch("rate_limit.get_settings", return_value=settings):
            return [self.client.get(path, headers=headers or {}).status_code for _ in range(times)]

    def test_a_visitor_is_held_to_the_route_cap(self) -> None:
        self.assertEqual(self.statuses("/open", 3), [200, 200, 429])

    def test_a_partner_keeps_its_own_allowance_past_the_route_cap(self) -> None:
        self.assertEqual(self.statuses("/open", 6, {"X-Siamsil-Key": KEY}), [200] * 5 + [429],
                         "the key's allowance (5), not the route's visitor cap (2)")

    def test_a_route_that_caps_partners_holds_them_too(self) -> None:
        self.assertEqual(self.statuses("/guarded", 3, {"X-Siamsil-Key": KEY}), [200, 200, 429])

    def test_a_cap_never_raises_a_partner_above_its_own_allowance(self) -> None:
        small_key = "sk_siamsil_small-key"
        entries = f"{self.ENTRY_5},small:{hashlib.sha256(small_key.encode()).hexdigest()}:1"
        settings = SimpleNamespace(rate_limit_per_minute=100, partner_keys=SecretStr(entries))
        with patch("rate_limit.get_settings", return_value=settings):
            codes = [self.client.get("/guarded", headers={"X-Siamsil-Key": small_key}).status_code for _ in range(3)]
        self.assertEqual(codes, [200, 429, 429], "an allowance of 1 stays 1 on a route capped at 2")

    def test_which_real_routes_cap_partners(self) -> None:
        """Every capped route is listed here, so a new cap forces a choice: visitors only, or everyone."""
        from identity import router as identity_module
        from routers import ai, bible, dictionary, search, translate, words
        from speech import router as speech_module

        found: dict[str, bool] = {}
        for module in (ai, bible, dictionary, search, translate, words, identity_module, speech_module):
            router = module.router
            dependencies = [*router.dependencies]
            for route in router.routes:
                dependencies.extend(getattr(route, "dependencies", []))
            for dependency in dependencies:
                call = dependency.dependency
                if getattr(call, "per_minute", None) is not None:
                    found[call.bucket] = call.cap_partners
        self.assertEqual(
            found,
            {
                "bible-search": False,   # read: only costly for anonymous traffic
                "translate_exp": False,  # compute: also bounded by two at a time (503 when busy)
                "feedback": True,        # writes into the review store
                "identity": True,        # sign-in surface
                "speech": True,          # administrator and editor routes
            },
        )


if __name__ == "__main__":
    unittest.main()
