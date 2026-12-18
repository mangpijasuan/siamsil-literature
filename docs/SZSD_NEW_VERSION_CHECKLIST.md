# Checklist: putting a new dictionary version live

A short list to follow each time you replace the live dictionary (v1.0 to v1.1, and so on). The full commands are in
[SZSD_RELEASE_RUNBOOK.md](SZSD_RELEASE_RUNBOOK.md). Everything here is done by the owner on their own computer; nothing
publishes by itself. Tick the boxes on a copy of this list for each release (for example in the release ledger).

Release: v____   Date: ____________

## 1. Before you start

- [ ] Upload the new workbook to the private `siamsil-data` repository, in `dictionary/szsd/master/`, named
      `Siamsil_SZSD_Master_Dictionary_75K_Zomi_Clean-vX.Y.xlsx`. Keep the old file for rollback.
- [ ] Pull the latest `siamsil` code (`git pull`) so the audit and build scripts are current.
- [ ] Note the current live values of the four Coolify settings (see step 7). They are your way back.

## 2. Audit the workbook

- [ ] Run the audit (runbook step 3). Check the total senses, the layers and their counts, and that no column heading
      error appears.
- [ ] Compare the layers with the last release: any layer added, removed or renamed? Any change in its rights source?
- [ ] For each layer, decide whether you approve it. Approve only layers you have reviewed. AI-drafted layers stay held
      until you review them.
- [ ] Check the rights register: a layer whose register entry is pinned to an older file is labelled not-allowed for
      outside AI and paid use until you re-attest the new file. Re-attest if you want it allowed.

## 3. Record your approvals

- [ ] Create `dictionary/szsd/reviews/owner-approvals-vX.Y.jsonl` (one batch line per approved layer, pinned to the
      workbook's SHA-256). You write and save it; it is your decision.
- [ ] Re-run the audit with the approvals file. Check `approval_errors` is empty and the eligible count is what you expect.
- [ ] Merge the approvals file (and the intake note, counts and fingerprints only) into `siamsil-data` `main` by pull
      request. **Make sure both are merged before building**, or the build says "approvals file not found".

## 4. Build from a clean copy

- [ ] Update the local `siamsil-data`, then make or refresh the clean copy: `git clone --branch main siamsil-data
      siamsil-data-build` (or `git pull` in both folders: the copy's origin is your local folder, so pull there first).
      `git status --porcelain` in the copy must print nothing.
- [ ] Run the build with `SIAMSIL_DATA_REPO=../siamsil-data-build` and `--szsd-approvals` (runbook step 5). Keep the
      Mac awake (`caffeinate -i`).
- [ ] Check the build's eligible count, the note about pinned rights, and the per-source counts with the counts-only query.

## 5. Package and make the manifest

- [ ] `python3 backend/scripts/package_data.py` and note `BUNDLE_SHA`. The parallel corpus stays withheld.
- [ ] Make the manifest (runbook step 7) with `--approved-by "<your name>"`. Add `--eval-set` only if a finished
      evaluation set (`.jsonl`) exists. Note `MANIFEST_SHA`.

## 6. Upload

- [ ] Upload the bundle and `release.production.json` to `releases/sha256-<BUNDLE_SHA>/` with `--no-overwrite`.
      Use your real Cloudflare account ID in the endpoint (no placeholders).
- [ ] `aws s3 ls` shows both files at the right sizes. Do not touch the previous release's folder.

## 7. Switch the live site (Coolify, Siamsil Literature app)

Change **all four** settings, then redeploy:

- [ ] `SIAMSIL_DATA_BUNDLE_S3_KEY` = `releases/sha256-<BUNDLE_SHA>/siamsil-data.tar.gz`
- [ ] `SIAMSIL_DATA_BUNDLE_SHA256` = `<BUNDLE_SHA>`
- [ ] `SIAMSIL_DATA_RELEASE_MANIFEST_SHA256` = `<MANIFEST_SHA>`
- [ ] `SIAMSIL_DATA_RELEASE_MANIFEST_KEY` = `releases/sha256-<BUNDLE_SHA>/release.json`
      (if it is left on the old folder the API logs `cannot download the release manifest (HTTP 404)` and restarts in a loop)
- [ ] `SIAMSIL_RIGHTS_SHA256`, if it is set.
- [ ] Redeploy and wait for it to finish.

## 8. Verify

- [ ] `python3 backend/scripts/check_release.py --url https://api.siamsil.org` shows the new dictionary count and
      `ready: true`.
- [ ] On siamsil.org, search a common word: entries name the new version, results carry `permissions`.
- [ ] If the API keeps restarting: in the server terminal run `docker ps -a | grep api-` and `docker logs <container>`.
      The log names the cause. Roll back (below) if you need the site back quickly.

## 9. Record it

- [ ] Add the release ledger row in `siamsil-data` (`dictionary/szsd/releases/`): workbook and SHA-256, approvals file,
      layers and counts, build command, commits, `BUNDLE_SHA`, `MANIFEST_SHA`, approval time (UTC), switch date, the
      previous release's four values.
- [ ] Update `docs/DICTIONARY.md` if the version decision changed.

## Rollback

Put the previous release's four values back **together** and redeploy; then run the verify step again. Never leave a
new manifest hash with an older bundle. Keep every old release folder in the bucket.

## Reminders

- Never put workbooks, databases, bundles or keys in the public repository, and never unpause the GitHub data-release
  workflow.
- AI output is never recorded as human-verified. Your linguistic approval is not rights clearance: a layer needs both.
- Partner API keys (for example ZomiGPT) do not change with a dictionary release.
