"""Regression tests for the SZSD v1.0 header rename; synthetic records only."""
from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

import openpyxl

PROJECT_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(PROJECT_ROOT / "ml_pipeline" / "scripts"))
sys.path.insert(0, str(PROJECT_ROOT / "backend"))

from dictionary_sources import read_szsd_workbook  # noqa: E402
import szsd_release  # noqa: E402

OLD = "Standard Zomi (Tedim Clean)"
NEW = "Siamsil Zomi Standard Dictionary (Cleaned)"
HEADER = ["Entry ID", "Headword", "Part of speech", "Sense number", "Simple English definition",
          OLD, "Original Zomi", "Status", "Rules / Fixes Applied",
          "Burmese (reference only)", "Source File", "Source Reference"]
ROW = ["SYNTH-1", "example", "n.", 1, "Synthetic definition",
       "PLACEHOLDER_A; PLACEHOLDER_B", "PLACEHOLDER_OLD", "Approved (Native Reviewed)",
       "fixture", "PLACEHOLDER_MY", "Curated Modern (Reviewed)", "fixture row 1"]


class SzsdV1CompatibilityTests(unittest.TestCase):
    def setUp(self) -> None:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)

    def workbook(self, name, header, rows):
        path = self.root / name
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = "Master Dictionary"
        ws.append(header)
        for row in rows:
            ws.append(row)
        wb.save(path)
        wb.close()
        return path

    def v1_header(self):
        return [NEW if name == OLD else name for name in HEADER]

    def test_both_versions_preserve_identical_record_and_provenance(self):
        old = self.workbook("master-v4.xlsx", HEADER, [ROW])
        new = self.workbook("master-v1.0.xlsx", self.v1_header(), [ROW])
        old_record = read_szsd_workbook(old).records[0]
        new_record = read_szsd_workbook(new).records[0]
        self.assertEqual(new_record, old_record)
        self.assertEqual(new_record.equivalents[0], ("ctd", "equivalent", "PLACEHOLDER_A; PLACEHOLDER_B"))
        self.assertEqual(new_record.raw["Original Zomi"], "PLACEHOLDER_OLD")
        self.assertEqual(new_record.raw["Source File"], "Curated Modern (Reviewed)")

    def test_unknown_cleaned_column_fails_closed(self):
        unknown = [("Unsupported column" if name == OLD else name) for name in HEADER]
        path = self.workbook("bad.xlsx", unknown, [ROW])
        with self.assertRaisesRegex(ValueError, "missing required columns"):
            read_szsd_workbook(path)

    def test_both_cleaned_columns_are_ambiguous(self):
        path = self.workbook("ambiguous.xlsx", HEADER + [NEW], [ROW + ["PLACEHOLDER_OTHER"]])
        with self.assertRaisesRegex(ValueError, "ambiguous required columns"):
            read_szsd_workbook(path)

    def test_missing_rights_source_column_fails_closed(self):
        header = [("Unrecognized source" if name == "Source File" else name) for name in self.v1_header()]
        path = self.workbook("no-source.xlsx", header, [ROW])
        with self.assertRaisesRegex(ValueError, "missing required columns: Source File"):
            read_szsd_workbook(path)

    def test_zero_records_and_all_invalid_rows_fail_closed(self):
        for idx, rows in enumerate(([], [ROW[:5] + [None] + ROW[6:]])):
            with self.subTest(rows=len(rows)):
                path = self.workbook(f"empty-{idx}.xlsx", self.v1_header(), rows)
                with self.assertRaisesRegex(ValueError, "no usable senses"):
                    read_szsd_workbook(path)

    def test_audit_counts_skipped_rows_without_inventing_approval(self):
        invalid = ["SYNTH-2"] + ROW[1:5] + [None] + ROW[6:]
        new = self.workbook("master-v1.0.xlsx", self.v1_header(), [ROW, invalid])
        report = szsd_release.evaluate_workbook(new, rights_sources={})
        self.assertEqual(report.total_senses, 1)
        self.assertEqual(report.total_headwords, 1)
        self.assertEqual(report.eligible_senses, 0)
        self.assertEqual(report.summary_dict()["skipped_counts"], {"missing_required_field": 1})

    def test_workbook_fingerprint_gate_is_unchanged(self):
        old = self.workbook("master-v4.xlsx", HEADER, [ROW])
        new = self.workbook("master-v1.0.xlsx", self.v1_header(), [ROW])
        approval = {
            "approval": "owner_sole", "approver": "O01",
            "approved_at_utc": "2026-12-18T00:00:00Z",
            "workbook_sha256": szsd_release.file_sha256(old),
            "scope": "sense", "sense_id": "SYNTH-1",
        }
        path = self.root / "synthetic-approval.jsonl"
        path.write_text(json.dumps(approval) + "\n", encoding="utf-8")
        report = szsd_release.evaluate_workbook(new, rights_sources={}, approvals_path=path)
        self.assertEqual(report.total_senses, 1)
        self.assertEqual(report.eligible_senses, 0)
        self.assertEqual(len(report.approval_errors), 1)

        approval["workbook_sha256"] = szsd_release.file_sha256(new)
        path.write_text(json.dumps(approval) + "\n", encoding="utf-8")
        report = szsd_release.evaluate_workbook(new, rights_sources={}, approvals_path=path)
        self.assertEqual(report.approval_errors, [])
        # Linguistic approval still cannot override absent display rights.
        self.assertEqual(report.eligible_senses, 0)


if __name__ == "__main__":
    unittest.main()
