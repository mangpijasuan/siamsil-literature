"""Read-only preflight for one exported CTranslate2 model; never grants release approval."""
from __future__ import annotations

import argparse
import hashlib
import json
import re
from pathlib import Path

SHA256 = re.compile(r"^[0-9a-fA-F]{64}$")
REQUIRED = ("serving.json", "model.bin", "tokenizer.json", "config.json")


def digest(path: Path) -> str:
    result = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1024 * 1024), b""):
            result.update(block)
    return result.hexdigest()


def read_object(path: Path) -> dict:
    result = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(result, dict):
        raise ValueError("expected JSON object")
    return result


def preflight(model: Path, rights: Path, scope: str, expected_manifest: str | None = None) -> dict:
    """Return only categories, counts and booleans; do not disclose paths or source names."""
    failures: set[str] = set()
    report = {"scope": scope, "training_source_count": 0, "training_rights_blocked": 0,
              "commercial_rights_blocked": 0, "weights_match": False,
              "manifest_pinned": False, "release_approved": False}
    if not model.is_dir():
        failures.add("model_directory_missing")
    elif any(not (model / f).is_file() or (model / f).is_symlink()
             or (model / f).stat().st_size == 0 for f in REQUIRED):
        failures.add("required_artifact_missing_empty_or_symlink")
    else:
        serving = read_object(model / "serving.json")
        # Parsing verifies structure only, not the ability to perform inference.
        read_object(model / "config.json")
        read_object(model / "tokenizer.json")
        if expected_manifest:
            report["manifest_pinned"] = bool(SHA256.fullmatch(expected_manifest)
                and digest(model / "serving.json") == expected_manifest.lower())
            if not report["manifest_pinned"]:
                failures.add("manifest_pin_mismatch")
        else:
            failures.add("trusted_manifest_pin_missing")
        expected_weights = serving.get("weights_sha256")
        report["weights_match"] = bool(isinstance(expected_weights, str)
            and SHA256.fullmatch(expected_weights)
            and digest(model / "model.bin") == expected_weights.lower())
        if not report["weights_match"]:
            failures.add("weights_hash_missing_or_mismatch")
        base = serving.get("base_model")
        if not isinstance(base, str) or not base.strip():
            failures.add("base_model_unknown")
        elif scope == "commercial" and "nllb" in base.lower():
            # Project rights register excludes NLLB from paid translation.
            failures.add("nllb_commercial_use_blocked")
        if not all(isinstance(serving.get(k), str) and serving[k].strip()
                   for k in ("name", "version")):
            failures.add("model_identity_missing")
        if serving.get("cleared_for_serving") is not True or serving.get("uncleared_sources") != []:
            failures.add("export_not_training_cleared")
        training = serving.get("training_data")
        if not isinstance(training, dict):
            training = {}
        rows = training.get("rows_by_source")
        recorded = training.get("train_rights")
        if (not isinstance(rows, dict) or not rows or
                not all(isinstance(k, str) and isinstance(v, int) and not isinstance(v, bool)
                        and v > 0 for k, v in rows.items()) or
                not isinstance(recorded, dict) or set(recorded) != set(rows)):
            failures.add("training_source_metadata_missing_or_inconsistent")
        else:
            current = read_object(rights).get("sources")
            if not isinstance(current, dict):
                raise ValueError("missing rights register")
            report["training_source_count"] = len(rows)
            for source in rows:
                entry = current.get(source)
                if not isinstance(entry, dict):
                    entry = {}
                if recorded[source] != "cleared" or entry.get("train") != "cleared":
                    report["training_rights_blocked"] += 1
                if scope == "commercial" and entry.get("commercial") != "cleared":
                    report["commercial_rights_blocked"] += 1
            if report["training_rights_blocked"]:
                failures.add("current_training_rights_not_cleared")
            if report["commercial_rights_blocked"]:
                failures.add("current_commercial_rights_not_cleared")
    report["blockers"] = sorted(failures)
    report["preflight_passed"] = not failures
    return report


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model-dir", type=Path, required=True)
    parser.add_argument("--rights", type=Path, required=True, help="Current owner-controlled rights register")
    parser.add_argument("--scope", choices=("commercial", "noncommercial"), default="commercial")
    parser.add_argument("--expected-manifest-sha256", help="Independently recorded trusted serving.json digest")
    args = parser.parse_args(argv)
    try:
        report = preflight(args.model_dir, args.rights, args.scope, args.expected_manifest_sha256)
    except (OSError, ValueError, TypeError, OverflowError, RecursionError):
        # Exception text may contain private filesystem paths or input. Never print it.
        report = {"preflight_passed": False, "release_approved": False,
                  "blockers": ["artifact_or_rights_unreadable_or_invalid"]}
    print(json.dumps(report, sort_keys=True))
    return 0 if report["preflight_passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
