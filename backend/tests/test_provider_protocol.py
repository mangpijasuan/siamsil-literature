import unittest
from services.provider_protocol import build_request, response_text


class ProviderProtocolTests(unittest.TestCase):
    def test_provider_formats_and_secret_redaction(self):
        for provider in ("openai", "gemini", "anthropic"):
            request = build_request(provider, "sample-model", "secret-test-key", "Translate", "synthetic input")
            self.assertNotIn("secret-test-key", repr(request))
            self.assertNotIn("synthetic input", repr(request))
            self.assertTrue(request.url.startswith("https://"))
        self.assertFalse(build_request("openai", "sample", "key", "rule", "text").body["store"])

    def test_malformed_model_and_oversize_refused(self):
        with self.assertRaises(ValueError):
            build_request("gemini", "../bad", "key", "rule", "text")
        with self.assertRaises(ValueError):
            build_request("anthropic", "sample", "key", "rule", "x" * 10001)

    def test_provider_response_parsing_and_incomplete_refusal(self):
        self.assertEqual(response_text("openai", {"status": "completed", "output": [{"type": "message", "content": [{"type": "output_text", "text": "hello"}]}]}), "hello")
        self.assertEqual(response_text("gemini", {"candidates": [{"finishReason": "STOP", "content": {"parts": [{"text": "hello"}]}}]}), "hello")
        self.assertEqual(response_text("anthropic", {"stop_reason": "end_turn", "content": [{"type": "text", "text": "hello"}]}), "hello")
        for provider in ("openai", "gemini", "anthropic"):
            with self.assertRaisesRegex(ValueError, "Provider response unavailable"):
                response_text(provider, {"secret": "must not leak"})
        with self.assertRaises(ValueError):
            response_text("anthropic", {"stop_reason": "max_tokens", "content": [{"type": "text", "text": "truncated"}]})


if __name__ == "__main__":
    unittest.main()
