# Production sentence translation recovery

## Incident and scope

The public status endpoint reported `available: false` with
`/data/models is not a model folder or models directory`. Dictionary lookup
continued to work. The existing experimental MT route and UI are intact.
This runbook does not authorize a release or change production.

## 1. Owner-only local preflight (Mac)

Stop external coding assistants before handling model artifacts. Use a private,
owner-operated terminal. From the repository root, find candidate serving
directories without opening training data:

```sh
find models -maxdepth 2 -type f -name serving.json -print
```

The repository's `docs/TRAINING_MAC.md` also records a private model backup.
Do not publish models, copy raw training data, or download the backup into
production. If restoration from backup is needed, use a new private staging
directory and verify its remote privacy, pinned revision and every checksum
before considering transfer. Never overwrite the original model.

Choose **one** exported directory. Confirm a trusted, independently recorded
SHA-256 of its serving manifest (for example, from a previously approved,
verified backup manifest). Do not create a new pin from an untrusted artifact
and call it verification. The current rights register must be owner-controlled
and valid for this intended use. Paid integrations or commercial use require
commercial scope.

```sh
python3 ml_pipeline/scripts/check_mt_recovery.py \
  --model-dir "$MODEL_DIR" \
  --rights "$RIGHTS_REGISTER" \
  --scope commercial \
  --expected-manifest-sha256 "$TRUSTED_SERVING_SHA256"
```

Set the three shell variables to the verified local paths/pin first. The tool
reads the serving manifest, config/tokenizer JSON, weights and rights metadata,
not training examples. It prints counts, booleans and error categories only;
inspect the output before sharing it. A nonzero exit blocks promotion.
A pass is **not** production approval, commercial certification, or evidence of
translation quality. It checks the manifest pin and its declared weights hash;
independently compare all files with the trusted backup manifest, including tokenizer/config.
Confirm current source and base-model permission for the actual serving scope,
private artifact integrity, model identity, evaluation and founder approval.
The documented NLLB base weights are excluded by project policy from commercial
use; a noncommercial-only model must not be exposed to paid services such as
ZomiGPT. Unknown rights never count as clearance.

## 2. Read-only Coolify API inspection

In the existing API container console (not the web or postgres container):

```sh
printenv SIAMSIL_EXPERIMENTAL_MT_DIR
ls -ld /data /data/models
find /data/models -maxdepth 2 -name serving.json -type f
```

Check persistent storage in Coolify, verify that the mounted directory and API
user match the intended location, and record the deployment revision and
previous configuration. Do not print all environment variables, credentials,
source data or private model contents. Check disk capacity and container
memory headroom before staging an approved artifact.

## 3. Stage without serving it

Only after the owner clears the selected artifact and use, transfer the exact
export to private storage via an authorized SSH/SFTP or approved private
artifact mechanism. Use a unique staging directory outside the currently
configured model root. Verify all file hashes against the trusted manifest on
both ends. No corpus, evaluation set, credentials or training checkpoint should
be transferred. Do not replace an active folder or place uncleared siblings in
a configured parent directory. Prefer a versioned single serving directory
rather than enabling every child of /data/models.

Use an isolated staging API (not production) with
`SIAMSIL_EXPERIMENTAL_MT_DIR` pointing to the selected directory. Keep
`SIAMSIL_EXPERIMENTAL_MT_ALLOW_UNCLEARED` false/unset and preserve all existing
data and rights settings. Run the actual model-load and generation smoke tests
in both directions with harmless operator-authored inputs that are not in the
private benchmark. Check paragraph behavior, length limits, unreviewed labeling,
dictionary regression, latency and resource usage. The founder must review
meaning and naturalness. No automatic approval or publication.

## 4. Explicit production approval and rollback

Show the exact selected release, artifact verification, rights decisions,
staging results and planned change to the founder before activation. After
explicit approval, mount that one versioned serving directory and configure
`SIAMSIL_EXPERIMENTAL_MT_DIR` to its in-container path. Restart only the API
service using Coolify (the loader caches its status). Leave database and
dictionary storage untouched; retain the previous configuration and artifact.

Check:

```sh
curl -fsS https://api.siamsil.org/health/ready >/dev/null
curl -fsS https://api.siamsil.org/api/v1/translate/experimental |
  python3 -c 'import json,sys; r=json.load(sys.stdin); ok=r.get("available") is True and bool(r.get("systems")); print("model available:",ok); sys.exit(0 if ok else 1)'
```

The second command can also serve as a read-only periodic monitoring probe.
Repeat both-direction generation and dictionary smoke tests through the live
UI. Do not claim accuracy from availability. If any check fails, restore the
previous environment/mount and restart the API; dictionary retrieval must
remain operational. Keep ZomiGPT routing unchanged during recovery.

## Tests

```sh
python3 -m unittest discover -s ml_pipeline/tests -p test_check_mt_recovery.py -v
```

These tests use synthetic files only. Actual inference requires the approved
artifact and isolated staging runtime.
