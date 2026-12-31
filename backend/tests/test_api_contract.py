from __future__ import annotations

import sys
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

from fastapi.testclient import TestClient

BACKEND_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_ROOT))

from main import app  # type: ignore  # noqa: E402
from database import DatabaseReadiness  # type: ignore  # noqa: E402


class ApiContractTests(unittest.TestCase):
    def setUp(self) -> None:
        self.client = TestClient(app)

    def test_liveness_includes_request_id(self) -> None:
        response = self.client.get("/health/live")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "ok")
        self.assertTrue(response.headers["X-Request-ID"])

    def test_valid_request_id_is_preserved(self) -> None:
        response = self.client.get("/health/live", headers={"X-Request-ID": "test-request-123"})

        self.assertEqual(response.headers["X-Request-ID"], "test-request-123")

    def test_readiness_reports_dependency_checks(self) -> None:
        engine = Mock()
        engine.available = True
        engine.db_path = Path("/test/siamsil_language.sqlite")
        engine.counts.return_value = {
            "dictionary_entries": 20_826,
            "parallel_sentences": 1_775_043,
            "verified_dictionary": 0,
        }
        store = Mock()
        store.metadata = {"dataset": "test"}

        database = DatabaseReadiness(ready=True, detail={"status": "ok", "required": True})

        with patch("main.get_engine", return_value=engine), patch(
            "main.get_store", return_value=store
        ), patch("main.check_application_database", return_value=database):
            response = self.client.get("/health/ready")

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["status"], "ok")
        self.assertEqual(payload["checks"]["language_database"]["status"], "ok")
        self.assertEqual(payload["checks"]["content_data"]["status"], "ok")
        self.assertEqual(payload["checks"]["application_database"]["status"], "ok")

    def test_readiness_exposes_content_counts_but_not_the_rest_of_the_metadata(self) -> None:
        """The home page's "Bible verses" figure reads metadata.counts; the file name and import time stay private."""
        engine = Mock()
        engine.available = True
        engine.counts.return_value = {"dictionary_entries": 1, "parallel_sentences": 0, "verified_dictionary": 0}
        store = Mock()
        store.metadata = {
            "source_file": "private-workbook-name.xlsx",
            "imported_at": "2026-12-01T00:00:00+00:00",
            "counts": {"bible_verses": 31102, "daily_use_pairs": 12, "note": "text", "flag": True},
        }
        database = DatabaseReadiness(ready=True, detail={"status": "ok", "required": True})

        with patch("main.get_engine", return_value=engine), patch("main.get_store", return_value=store), patch(
            "main.check_application_database", return_value=database
        ):
            response = self.client.get("/health/ready")

        self.assertEqual(response.json()["metadata"], {"counts": {"bible_verses": 31102, "daily_use_pairs": 12}})
        self.assertNotIn("private-workbook-name", response.text)
        self.assertNotIn("imported_at", response.text)

    def test_readiness_has_empty_metadata_when_the_store_has_no_counts(self) -> None:
        engine = Mock()
        engine.available = True
        engine.counts.return_value = {"dictionary_entries": 1, "parallel_sentences": 0, "verified_dictionary": 0}
        store = Mock()
        store.metadata = {}
        database = DatabaseReadiness(ready=True, detail={"status": "ok", "required": True})

        with patch("main.get_engine", return_value=engine), patch("main.get_store", return_value=store), patch(
            "main.check_application_database", return_value=database
        ):
            response = self.client.get("/health/ready")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["metadata"], {})

    def test_validation_errors_use_standard_envelope(self) -> None:
        response = self.client.get("/api/v1/search", headers={"X-Request-ID": "validation-test"})

        self.assertEqual(response.status_code, 422)
        payload = response.json()["error"]
        self.assertEqual(payload["code"], "validation_error")
        self.assertEqual(payload["request_id"], "validation-test")
        self.assertTrue(payload["details"])

    def test_not_found_uses_standard_envelope(self) -> None:
        response = self.client.get("/does-not-exist", headers={"X-Request-ID": "missing-test"})

        self.assertEqual(response.status_code, 404)
        payload = response.json()["error"]
        self.assertEqual(payload["code"], "http_404")
        self.assertEqual(payload["request_id"], "missing-test")

    def test_public_v1_success_responses_have_openapi_models(self) -> None:
        schema = app.openapi()
        versioned_paths = {
            path: methods for path, methods in schema["paths"].items() if path.startswith("/api/v1/")
        }

        self.assertTrue(versioned_paths)
        for path, methods in versioned_paths.items():
            for method, operation in methods.items():
                with self.subTest(path=path, method=method):
                    response_schema = operation["responses"]["200"]["content"]["application/json"]["schema"]
                    self.assertTrue(response_schema)

    def test_baseline_security_headers_and_sanitized_readiness(self) -> None:
        engine = Mock()
        engine.available = True
        engine.db_path = Path("/secret/internal/siamsil_language.sqlite")
        engine.counts.return_value = {
            "dictionary_entries": 100,
            "parallel_sentences": 200,
            "verified_dictionary": 5,
        }
        store = Mock()
        database = DatabaseReadiness(ready=True, detail={"status": "ok", "required": True})

        with patch("main.get_engine", return_value=engine), patch(
            "main.get_store", return_value=store
        ), patch("main.check_application_database", return_value=database):
            response = self.client.get("/health/ready")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers["X-Content-Type-Options"], "nosniff")
        self.assertEqual(response.headers["X-Frame-Options"], "DENY")
        self.assertEqual(response.headers["Referrer-Policy"], "strict-origin-when-cross-origin")
        self.assertNotIn("path", response.json()["checks"]["language_database"])
        self.assertNotIn("identity", response.json()["checks"])

    def test_health_returns_503_when_degraded(self) -> None:
        engine = Mock()
        engine.available = False
        engine.counts.return_value = {
            "dictionary_entries": 0,
            "parallel_sentences": 0,
            "verified_dictionary": 0,
        }
        database = DatabaseReadiness(ready=True, detail={"status": "ok", "required": True})

        with patch("main.get_engine", return_value=engine), patch(
            "main.get_store", return_value=Mock()
        ), patch("main.check_application_database", return_value=database):
            response = self.client.get("/health")

        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json()["status"], "degraded")

    def test_oversized_public_request_body_returns_413(self) -> None:
        oversized = "a" * 70_000
        response = self.client.post("/api/v1/ai/ask", json={"message": oversized})
        self.assertEqual(response.status_code, 413)
        self.assertEqual(response.json()["error"]["code"], "http_413")
        self.assertEqual(response.headers["X-Content-Type-Options"], "nosniff")

    def test_streamed_oversized_request_body_without_content_length_returns_413(self) -> None:
        def chunks():
            yield b'{"message":"'
            for _ in range(7):
                yield b"a" * 10_000
            yield b'"}'

        response = self.client.post(
            "/api/v1/ai/ask",
            content=chunks(),
            headers={"Content-Type": "application/json"},
        )
        self.assertEqual(response.status_code, 413)
        self.assertEqual(response.json()["error"]["code"], "http_413")

    def test_translate_enforces_retrieval_length_limit(self) -> None:
        engine = Mock()
        engine.available = True
        engine.release.return_value = "test-release"
        engine.search_dictionary.return_value = []
        engine.search_parallel.return_value = []
        store = Mock()
        store.search_translate.return_value = []
        versions = Mock()
        versions.available = False

        with patch("routers.translate.get_engine", return_value=engine), patch(
            "routers.translate.get_store", return_value=store
        ), patch("routers.translate.get_bible_versions", return_value=versions):
            ok = self.client.post("/api/v1/translate", json={"text": "a" * 500})
            self.assertEqual(ok.status_code, 200)
            self.assertEqual(len(ok.json()["input"]), 500)

            over_one = self.client.post("/api/v1/translate", json={"text": "a" * 501})
            self.assertEqual(over_one.status_code, 422)

            over_max = self.client.post("/api/v1/translate", json={"text": "a" * 2000})
            self.assertEqual(over_max.status_code, 422)


if __name__ == "__main__":
    unittest.main()
