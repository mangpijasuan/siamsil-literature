"""Hosted CORS rules: HTTPS origins only, never '*', and a refused start names the offending value."""
from __future__ import annotations

import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

from pydantic import ValidationError

BACKEND_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_ROOT))

from settings import Settings  # type: ignore  # noqa: E402

DATABASE = "postgresql+psycopg://siamsil:secret@postgres:5432/siamsil"


def hosted(**extra) -> Settings:
    return Settings(environment="production", database_url=DATABASE, _env_file=None, **extra)


class CorsOriginTests(unittest.TestCase):
    def test_https_origins_are_accepted_in_production(self) -> None:
        settings = hosted(cors_origins=["https://siamsil.org", "https://www.siamsil.org"])
        self.assertEqual(settings.cors_origins, ["https://siamsil.org", "https://www.siamsil.org"])

    def test_an_http_origin_is_refused_and_named(self) -> None:
        with self.assertRaises(ValidationError) as caught:
            hosted(cors_origins=["https://siamsil.org", "http://localhost:3000", "http://staging.example"])
        message = str(caught.exception)
        self.assertIn("must use HTTPS", message)
        self.assertIn("'http://localhost:3000'", message)
        self.assertIn("'http://staging.example'", message)
        self.assertNotIn("'https://siamsil.org'", message)

    def test_a_wildcard_is_refused_and_says_what_to_set(self) -> None:
        with self.assertRaises(ValidationError) as caught:
            hosted(cors_origins=["*"])
        self.assertIn("SIAMSIL_CORS_ORIGINS", str(caught.exception))

    def test_the_documented_environment_value_is_accepted(self) -> None:
        """deploy/*/.env.example and docs/DEPLOY.md give the value as a JSON list."""
        env = {"SIAMSIL_CORS_ORIGINS": '["https://siamsil.org","https://www.siamsil.org"]'}
        with patch.dict(os.environ, env):
            settings = Settings(environment="production", database_url=DATABASE, _env_file=None)
        self.assertEqual(settings.cors_origins, ["https://siamsil.org", "https://www.siamsil.org"])

    def test_an_http_origin_in_the_environment_is_refused(self) -> None:
        env = {"SIAMSIL_CORS_ORIGINS": '["https://siamsil.org","http://localhost:3000"]'}
        with patch.dict(os.environ, env), self.assertRaises(ValidationError) as caught:
            Settings(environment="production", database_url=DATABASE, _env_file=None)
        self.assertIn("'http://localhost:3000'", str(caught.exception))

    def test_development_keeps_its_local_http_origins(self) -> None:
        settings = Settings(environment="development", _env_file=None, cors_origins=["http://localhost:3000"])
        self.assertEqual(settings.cors_origins, ["http://localhost:3000"])


if __name__ == "__main__":
    unittest.main()
