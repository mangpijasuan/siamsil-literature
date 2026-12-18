# SZSD release runbook: from a new dictionary master to the live site

Status: operator procedure, written 2026-12-18 for SZSD v1.0 (which replaces v4, owner decision 2026-12-18) and reusable for later versions: replace the version in the file names. It describes steps the **owner** runs on the computer that holds the private `siamsil-data` repository. Nothing here is automated, and no step publishes anything by itself.

Read first: [DICTIONARY.md](DICTIONARY.md), [DATA_RELEASES.md](DATA_RELEASES.md), [DEPLOY.md](DEPLOY.md) §2, [DATA_RIGHTS.md](DATA_RIGHTS.md), [GOVERNANCE.md](GOVERNANCE.md).

## Rules that apply to every step

- **The owner decides** what is approved and when it goes live. AI agents propose and may draft; they never record an approval, never run the real-data steps below, and never unpause the protected data-release workflow (`.github/workflows/data-release.yml`, on safety hold, see [DATA_RELEASES.md](DATA_RELEASES.md)).
- **Real dictionary text stays private.** Run the audit and build on your own computer, outside AI-accessible folders. Share only counts and fingerprints. Never commit a workbook, a database or a bundle to this public repository, and never upload them as a workflow artifact.
- **An approval applies to one exact file.** Approvals are pinned to the workbook's SHA-256, so the approvals for an older version do not apply to a new one.
- **Rights and approval are separate gates.** A sense reaches the live site only if its workbook layer is cleared for `display` in `data/rights.json` **and** you approved it. Rights clearance does not approve language; approval does not clear rights ([RIGHTS_POLICY.md](RIGHTS_POLICY.md)).
- **Releases are immutable.** Every release goes to a new, digest-named folder in the private bucket. Never overwrite or republish different bytes under an existing key. Keep older releases for rollback.

## Before you start

1. `siamsil` and `siamsil-data` are cloned side by side and both are up to date (`git pull`).
2. The new workbook is in `siamsil-data/dictionary/szsd/master/` under a new version-named file, uploaded by pull request. The older versions stay.
3. Python 3.11+ with the backend and `ml_pipeline` requirements installed (`pip install -r backend/requirements.txt -r ml_pipeline/requirements.txt`), and the AWS CLI with your upload profile for R2 (the Object Read & Write token; never put it in Coolify).
4. Set shell variables to save retyping (adjust the file name for the version):

```bash
WB=../siamsil-data/dictionary/szsd/master/Siamsil_SZSD_Master_Dictionary_75K_Zomi_Clean-v1.0.xlsx
APPROVALS=../siamsil-data/dictionary/szsd/reviews/owner-approvals-v1.0.jsonl
```

## A. Review (nothing is built or published)

### 1. Fingerprint and audit

```bash
sha256sum "$WB"            # on a Mac: shasum -a 256 "$WB"
python3 ml_pipeline/scripts/szsd_release.py audit --workbook "$WB" --json szsd-audit.json
```

The audit prints counts only: senses and headwords, and for each workbook layer how many are rights-cleared and how many would be eligible. Its JSON lists each layer's `source_file` name, `sense_count` and `batch_sha256`. Pass `--approvals "$APPROVALS"` once the approvals file exists (step 3).

A layer may show `"rights_pinned_to_other_file": true`. Path A attestations name one workbook file by SHA-256, so a layer whose rights record is pinned to an older file is **not** covered for outside-AI and paid use by that attestation. Its rows are still shown if the display gate clears them, but the API labels them not-allowed for those uses until you record an attestation for the new file in `data/rights.json`.

### 2. Record your approvals

Create `$APPROVALS`, one line for each layer you approve (the values come from the audit JSON):

```json
{"approval":"owner_sole","approver":"O01","approved_at_utc":"YYYY-MM-DDTHH:MM:SSZ","workbook_sha256":"<the workbook's SHA-256>","scope":"batch","source_file":"<layer name from the audit>","sense_count":<count from the audit>,"batch_sha256":"<batch_sha256 from the audit>"}
```

The build rejects a line when the workbook fingerprint, the sense count or the batch fingerprint no longer match, so an approval cannot silently cover rows that changed. A single sense can be approved with `"scope":"sense","sense_id":"…"` instead. Layers you leave out are excluded from the release. Commit the approvals file and a short intake note to `siamsil-data` by pull request. The note records the file name, SHA-256, date, counts, and which layers were approved.

### 3. Re-run the audit with the approvals

```bash
python3 ml_pipeline/scripts/szsd_release.py audit --workbook "$WB" --approvals "$APPROVALS" --json szsd-audit.json
```

Expect eligible senses above zero and an empty `approval_errors`. If a line is rejected, the message names the line and the reason.

## B. Build and test locally

### 4. Build the language database

```bash
python3 ml_pipeline/scripts/build_language_db.py --dictionary szsd75k --szsd-approvals "$APPROVALS"
```

The v1.0 workbook is the default; `--szsd-workbook` selects another file. Add the **same other options as the previous production build** (corrections, review decisions, evaluation sets). Record the full command in the release ledger (below) so the next release can repeat it. Only senses that are both rights-cleared and approved are written, and the entry source is named from the file name (for example "SZSD v1.0"). Each row records its layer's `rights_source`.

Check the result with counts only:

```bash
python3 - <<'PY'
import sqlite3
con = sqlite3.connect("file:data/processed/language/siamsil_language.sqlite?mode=ro", uri=True)
for row in con.execute("SELECT source, rights_source, COUNT(*) FROM dictionary_entries GROUP BY 1, 2"):
    print(row)
PY
```

### 5. Try it locally

Start the API against the new database (`SIAMSIL_LANGUAGE_DB=data/processed/language/siamsil_language.sqlite`). Search a few words and check that each result's `permissions` matches your rights decisions for its layer.

## C. Package and publish

### 6. Package

```bash
python3 backend/scripts/package_data.py
```

It writes `dist/siamsil-data.tar.gz` and prints its SHA-256 (**BUNDLE_SHA**). By default it removes the parallel corpus, which is not cleared. If the Bible versions also changed, run `ml_pipeline/scripts/import_usx_bibles.py` first.

### 7. Make the release manifest

```bash
python3 backend/scripts/release_manifest.py dist/siamsil-data.tar.gz \
  --output dist/release.production.json --production \
  --data-repo ../siamsil-data --no-exports --withhold-parallel-corpus \
  --approved-by "<your name>" --approved-at YYYY-MM-DDTHH:MM:SS
```

Add `--quality-report` and `--removals` as in the previous release, and `--eval-set` only for a finished evaluation set (a `.jsonl`). A folder holding only an untranslated `*.sources.csv` list has no finished set: leave `--eval-set` out, and the manifest records that none is included. It prints the manifest's own SHA-256 (**MANIFEST_SHA**). Only a person supplies `--approved-by`; it is your recorded release approval.

### 8. Upload to the private bucket

```bash
ENDPOINT='https://<ACCOUNT_ID>.r2.cloudflarestorage.com'
RELEASE_URI="s3://siamsil-data-bundle/releases/sha256-${BUNDLE_SHA:?set the bundle digest}"
aws s3 cp --no-overwrite dist/siamsil-data.tar.gz "$RELEASE_URI/siamsil-data.tar.gz" --profile siamsil-r2-upload --endpoint-url "$ENDPOINT" --region auto
aws s3 cp --no-overwrite dist/release.production.json "$RELEASE_URI/release.json" --profile siamsil-r2-upload --endpoint-url "$ENDPOINT" --region auto
```

### 9. Switch the live site

In Coolify, change these settings on the `api` service **together**, then redeploy the API:

```text
SIAMSIL_DATA_BUNDLE_S3_KEY=releases/sha256-<BUNDLE_SHA>/siamsil-data.tar.gz
SIAMSIL_DATA_BUNDLE_SHA256=<BUNDLE_SHA>
SIAMSIL_DATA_RELEASE_MANIFEST_SHA256=<MANIFEST_SHA>
SIAMSIL_DATA_RELEASE_MANIFEST_KEY=releases/sha256-<BUNDLE_SHA>/release.json
```

Before changing anything, copy the current values of all four settings (they are your rollback values). **`SIAMSIL_DATA_RELEASE_MANIFEST_KEY` must change with the other three whenever it is set**: if it still names the previous release's folder, the API cannot find the new manifest, logs `fetch_data: cannot download the release manifest (HTTP 404)` and restarts in a loop (first seen on the v1.0 release). If you also set `SIAMSIL_RIGHTS_SHA256`, update it too. On start the API verifies the manifest, every unpacked file and the rights register before replacing anything. If any check fails it installs nothing (a failed start is reported, not silently ignored; see [DATA_RELEASES.md](DATA_RELEASES.md)).

### 10. Verify

```bash
python3 backend/scripts/check_release.py --url https://api.siamsil.org
```

On siamsil.org, search "water": entries should name the new version, and API results carry a `permissions` section. Inside the `api` container, `python scripts/check_release.py --url http://127.0.0.1:8000 --data-root /data --sha256 <BUNDLE_SHA>` confirms the installed bundle's digest.

## Rollback

Restore the previous release's four values (key, bundle SHA-256, manifest SHA-256, manifest key) together and redeploy the API; repeat step 10. Do not delete the previous release's folder, and do not leave the newer manifest's hash in place with an older bundle: the API refuses to start.

## Release ledger

Keep one row per release, in `siamsil-data` (not this repository), so a rollback and an audit have what they need:

| Field | Value |
|---|---|
| Workbook file and SHA-256 | |
| Approvals file and commit in `siamsil-data` | |
| Layers approved, senses published | |
| Exact build command, with options | |
| Code commit of this repository | |
| `siamsil-data` commit | |
| BUNDLE_SHA and R2 key | |
| MANIFEST_SHA | |
| Approved by, and when (UTC) | |
| Date the settings were switched | |
| Previous release's three values (for rollback) | |
