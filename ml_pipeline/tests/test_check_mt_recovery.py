import hashlib
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parents[1] / "scripts"
sys.path.insert(0, str(SCRIPT_DIR))
from check_mt_recovery import preflight


class RecoveryPreflightTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.model = self.root / "model"
        self.model.mkdir()
        self.rights = self.root / "rights.json"
        self.rights.write_text(json.dumps({"sources": {"synthetic": {"train": "cleared", "commercial": "cleared"}}}))
        (self.model / "model.bin").write_bytes(b"synthetic weights")
        for f in ("tokenizer.json", "config.json"):
            (self.model / f).write_text("{}")
        self.serving = {"name": "synthetic", "version": "1", "base_model": "synthetic/model",
            "weights_sha256": hashlib.sha256(b"synthetic weights").hexdigest(),
            "cleared_for_serving": True, "uncleared_sources": [],
            "training_data": {"rows_by_source": {"synthetic": 2}, "train_rights": {"synthetic": "cleared"}}}
        self.save_manifest()

    def save_manifest(self):
        raw = json.dumps(self.serving).encode()
        (self.model / "serving.json").write_bytes(raw)
        self.pin = hashlib.sha256(raw).hexdigest()

    def check(self, scope="commercial"):
        return preflight(self.model, self.rights, scope, self.pin)

    def test_pass_is_not_release_approval(self):
        result = self.check()
        self.assertTrue(result["preflight_passed"])
        self.assertFalse(result["release_approved"])

    def test_missing_directory(self):
        self.assertIn("model_directory_missing", preflight(self.root / "missing", self.rights, "commercial")["blockers"])

    def test_missing_artifact(self):
        (self.model / "tokenizer.json").unlink()
        self.assertFalse(self.check()["preflight_passed"])

    def test_changed_weights(self):
        (self.model / "model.bin").write_bytes(b"tampered")
        self.assertIn("weights_hash_missing_or_mismatch", self.check()["blockers"])

    def test_missing_or_wrong_pin(self):
        self.assertIn("trusted_manifest_pin_missing", preflight(self.model, self.rights, "commercial")["blockers"])
        self.assertIn("manifest_pin_mismatch", preflight(self.model, self.rights, "commercial", "0" * 64)["blockers"])

    def test_current_rights_revoked(self):
        self.rights.write_text(json.dumps({"sources": {"synthetic": {"train": "unknown"}}}))
        result = self.check()
        self.assertEqual(result["training_rights_blocked"], 1)
        self.assertEqual(result["commercial_rights_blocked"], 1)
        self.assertFalse(result["preflight_passed"])

    def test_export_uncleared(self):
        self.serving["cleared_for_serving"] = False
        self.save_manifest()
        self.assertIn("export_not_training_cleared", self.check()["blockers"])

    def test_nllb_commercial_block(self):
        self.serving["base_model"] = "facebook/nllb-200-distilled-600M"
        self.save_manifest()
        self.assertIn("nllb_commercial_use_blocked", self.check()["blockers"])
        self.assertTrue(self.check("noncommercial")["preflight_passed"])

    def test_empty_training_sources(self):
        self.serving["training_data"] = {"rows_by_source": {}, "train_rights": {}}
        self.save_manifest()
        self.assertIn("training_source_metadata_missing_or_inconsistent", self.check()["blockers"])

    def test_cli_redacts_invalid_input(self):
        (self.model / "serving.json").write_text("PRIVATE_SYNTHETIC_MARKER")
        proc = subprocess.run([sys.executable, str(SCRIPT_DIR / "check_mt_recovery.py"),
            "--model-dir", str(self.model), "--rights", str(self.rights)], capture_output=True, text=True)
        self.assertEqual(proc.returncode, 1)
        self.assertNotIn("PRIVATE_SYNTHETIC_MARKER", proc.stdout + proc.stderr)
        self.assertNotIn(str(self.root), proc.stdout + proc.stderr)
        self.assertFalse(json.loads(proc.stdout)["preflight_passed"])


if __name__ == "__main__":
    unittest.main()
