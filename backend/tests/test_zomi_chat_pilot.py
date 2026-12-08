import json
import unittest
from services.zomi_chat_pilot import Source, Turn, prepare_conversation


class ChatPilotTests(unittest.TestCase):
    def prepare(self, **overrides):
        args = dict(provider="openai", model="test-model", key="test-key", question="Synthetic question", history=[], sources=[], may_send_source=lambda _id, _provider: True, processing_consent=True)
        args.update(overrides)
        return prepare_conversation(**args)

    def test_only_reviewed_authorized_non_evaluation_sources_are_sent(self):
        sources = [Source("ok", "synthetic approved", True), Source("denied", "restricted", True), Source("draft", "unreviewed", False), Source("eval", "protected", True, True)]
        prepared = self.prepare(sources=sources, may_send_source=lambda source, provider: source == "ok" and provider == "openai")
        payload = json.loads(prepared.request.body["input"])
        self.assertEqual(prepared.source_ids, ("ok",))
        self.assertEqual(payload["sources"], [{"id": "ok", "excerpt": "synthetic approved"}])
        for hidden in ("restricted", "unreviewed", "protected"):
            self.assertNotIn(hidden, prepared.request.body["input"])

    def test_history_is_bounded_and_processing_requires_consent(self):
        result = self.prepare(history=[Turn("user", f"turn {i}") for i in range(10)])
        payload = json.loads(result.request.body["input"])
        self.assertEqual(len(payload["history"]), 8)
        self.assertEqual(payload["history"][0]["text"], "turn 2")
        with self.assertRaises(ValueError):
            self.prepare(processing_consent=False)

    def test_source_authorization_failure_refuses_request(self):
        def unavailable(_id, _provider):
            raise RuntimeError("rights service unavailable")
        with self.assertRaises(RuntimeError):
            self.prepare(sources=[Source("x", "synthetic", True)], may_send_source=unavailable)

    def test_request_repr_does_not_leak_private_content_or_key(self):
        result = self.prepare(key="private-key", question="private question")
        self.assertNotIn("private-key", repr(result))
        self.assertNotIn("private question", repr(result))


if __name__ == "__main__":
    unittest.main()
