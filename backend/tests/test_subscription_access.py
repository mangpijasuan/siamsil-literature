from datetime import datetime, timedelta, timezone
import unittest

from services.subscription_access import AccessDecision, CapabilityGrant, decide_access


class SubscriptionAccessTests(unittest.TestCase):
    def setUp(self):
        self.now = datetime(2026, 1, 1, tzinfo=timezone.utc)
        self.grant = CapabilityGrant("ai.translate", self.now - timedelta(days=1), self.now + timedelta(days=1))

    def decision(self, user="learner", capability="ai.translate", grants=None, now=None):
        return decide_access(user_id=user, capability=capability, grants=grants, now=now or self.now)

    def test_guest_must_sign_in_even_if_a_grant_is_present(self):
        self.assertEqual(self.decision(user=None, grants=[self.grant]), AccessDecision.SIGN_IN)

    def test_grant_is_capability_specific_and_expires_exclusively(self):
        self.assertEqual(self.decision(grants=[self.grant]), AccessDecision.ALLOW)
        self.assertEqual(self.decision(capability="ai.chat", grants=[self.grant]), AccessDecision.UPGRADE)
        self.assertEqual(self.decision(grants=[self.grant], now=self.grant.valid_until), AccessDecision.UPGRADE)
        self.assertEqual(self.decision(grants=[self.grant], now=self.grant.valid_from - timedelta(seconds=1)), AccessDecision.UPGRADE)

    def test_missing_entitlement_store_fails_closed(self):
        self.assertEqual(self.decision(grants=None), AccessDecision.UNAVAILABLE)
        self.assertEqual(self.decision(grants=[]), AccessDecision.UPGRADE)

    def test_naive_timestamps_are_rejected(self):
        with self.assertRaises(ValueError):
            self.decision(grants=[self.grant], now=datetime(2026, 1, 1))
        bad = CapabilityGrant("ai.translate", datetime(2025, 1, 1), self.grant.valid_until)
        with self.assertRaises(ValueError):
            self.decision(grants=[bad])


if __name__ == "__main__":
    unittest.main()
