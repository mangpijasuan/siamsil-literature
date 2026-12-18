# Siamsil Songs: private catalog workflow

Status: **tooling and workflow; production activation is not verified, and no lyrics are in this repository.** The historical extraction and textual review counts below describe the November run, not the current owner's display permission. It builds on the merged reader (PR #108, `/songs` and `/api/songs`) and the private extraction scripts in `siamsil-data` (PR #12: `scripts/extract_galhiam_songs.py`, `scripts/export_approved_songs.py`, `songs/IMPORT_GUIDE.md`).

## Rights position (read first)

`data/rights.json` records `zomi_worship_songs` as `display: cleared` and `train: cleared` on written permission held privately by the owner, and **`redistribute: not_permitted`**. So songs may be *shown* in the app but not offered as a download or dataset. Display permission is also confirmed **per song** by the owner (`siamsil-data/songs/IMPORT_GUIDE.md`, step 3). The tooling therefore never decides permission: it records the owner's answer.

## Rules this workflow keeps

- Lyrics stay **outside every git checkout**. The tool refuses to read or write a lyrics file inside the checkout. The review sheet and every report contain **no lyrics**.
- Text is verbatim: line breaks, spacing, spelling and punctuation are not corrected.
- **Textual accuracy is not approved automatically.** A song becomes `approved` only when the owner's sheet says `approve` **and** `permission verified = yes`. `approve` without permission becomes `held`.
- Approved-only mode serves only songs with owner textual approval and permission evidence. The separately authorized unreviewed preview is described below. Deployment remains a separate owner decision.

## Steps (`ml_pipeline/scripts/songbook_catalog.py`)

```bash
# 1. in siamsil-data: page-level extraction (already built in PR #12), output outside the checkout
python scripts/extract_galhiam_songs.py --pdf "songs/Galhiam Labu.pdf" --out /secure/pages.jsonl
# 2. split pages into songs; every record is "unreviewed"; prints counts only
python3 ml_pipeline/scripts/songbook_catalog.py structure /secure/pages.jsonl --out /secure/draft.jsonl
# 3. an index for the owner (page range, number, title, key, flags, decision columns; no lyrics)
python3 ml_pipeline/scripts/songbook_catalog.py review-sheet /secure/draft.jsonl --out /secure/review.xlsx
# 4. the owner fills the sheet (decision, permission verified, confirmed number/title, author), then:
python3 ml_pipeline/scripts/songbook_catalog.py apply-review /secure/draft.jsonl /secure/review.xlsx --owner-code E01 --out /secure/reviewed.jsonl
# 5. only approved and permission-verified songs; same {"songs": [...]} contract as the siamsil-data exporter
python3 ml_pipeline/scripts/songbook_catalog.py export /secure/reviewed.jsonl --out /secure/catalog.json
```

The owner compares each sheet row with the PDF page range it names. A text correction is made by fixing the source and re-extracting; the sheet only confirms number, title and author.

## Extraction result on `songs/Galhiam Labu.pdf` (2026-11-29; counts only)

| Measure | Result |
|---|---|
| Pages | 266, all with a selectable text layer (no image-only pages, no OCR used) |
| Fidelity check | two independent extractors (PyMuPDF and poppler `pdftotext`) agree within 3% on word count for 265 of 266 pages (the largest difference is 4.6%); no replacement or control characters |
| Songs found | **257** (227 numbered, 30 unnumbered) across pages 1–258 |
| Numbering | numbers run 1 to 288 with **61 absent** (for example odd numbers early in the book); none duplicated; none out of order |
| Unnumbered | 30 titles with no number: 29 in the unnumbered supplement (pages 229–258) and 1 mid-book (page 13). Numbers are **not guessed**; the owner confirms them |
| Index pages | 8 pages (259–266) of titles, excluded from the songs; used as a cross-check: 247 of 257 song titles appear in it, so **10 are flagged `title_not_in_index`** |
| Key markers | 241 songs print a key such as (F) or (Key: E) |
| Sections | 194 choruses `(Cho)`, 39 numbered verses, 908 unnumbered stanzas (most verses are not numbered in the book) |
| Author credits | **0 found** in the text layer (no credit lines at all); every `author` is empty and needs the owner's input |
| Other flags | 1 song whose first printed verse is not numbered 1 |
| Status | 257 `unreviewed`, 0 approved, 8 index pages `excluded` |

Song boundaries are a heuristic (a numbered ALL-CAPS title, or an ALL-CAPS title alone at the top of a page). The cross-check and the flags are there to aim the owner's review, not to replace it.

## Reader connection (verified locally with synthetic content)

The merged reader reads `SIAMSIL_SONGS_API_URL` (HTTPS only) and optional `SIAMSIL_SONGS_API_TOKEN` through `frontend/app/api/songs/route.ts`. This was verified end to end on the production build with a **synthetic** three-song catalog served over HTTPS with a bearer token (self-signed certificate, test only): the route returned the catalog, the list, search, reader and font controls worked on desktop and mobile, there were no console errors and no horizontal overflow, including a very long title. Screenshots are in `docs/screenshots/songs-reader/` and contain **placeholder text only**. No frontend code changed.

## Remaining blockers and decisions (for the owner)

1. **Textual review.** The historical extraction had zero textual approvals. Approved-only mode requires the owner review sheet; separately authorized preview mode preserves the unreviewed label.
2. **Display permission.** The owner's December 8 confirmation for all Galhiam Labu songs is recorded in the private data repository (`songs/OWNER_DISPLAY_CONFIRMATION_2026-12-08.md`, PR #27). This does not establish textual accuracy or permission to redistribute. The approved-only workflow still records individual permission evidence.
3. **Catalog service:** the private mount below is an alternative to hosting the HTTPS catalog service. Production provisioning and activation remain owner decisions.
4. **Bulk exposure.** The current reader returns a metadata-only list and individual song detail (PR #251). Rate limits and grant terms still need operational verification before activation.
5. **Credits.** The PDF text has no author credits; the owner supplies them or leaves them empty.
6. **Unnumbered songs and number gaps** need the owner's confirmation against the printed book.

## Readiness

| Item | State |
|---|---|
| Structuring, review sheet, owner apply-review and export (`songbook_catalog.py`, 18 tests, synthetic data) | Built — development only |
| `/songs` reader (merged #108) with a synthetic catalog | Verified locally |
| Approved song catalog | Not verified; the historical extraction had zero textual approvals |
| Catalog source in production | Activation not verified |

## Owner-requested unreviewed preview

The owner requested seeing the songs before completing textual review and confirmed display permission for all songs. The optional `SIAMSIL_SONGS_PREVIEW_FILE` points to the private structured JSONL outside the checkout and outside the web root. Each preview is labelled unreviewed; it must never be represented as textually approved. The browser receives a metadata-only list and fetches one song at a time. Search covers titles, numbers and authors, not lyrics. This reduces bulk exposure but does not prevent scraping or guarantee compliance with the grant's terms; confirm those terms and apply appropriate access controls and rate limits before public deployment. Approved and unreviewed catalogs must not be mixed without reliable review status. Do not store lyrics in git, logs, public artifacts, or static assets. Leaving the preview path unset preserves the existing catalog source. Deploying requires a securely mounted file, confirmed rights terms, proxy configuration, production access and operational verification.

## Coolify: private mounted catalog

The Compose definition now provides a dedicated named volume, `siamsil_songs`, mounted **read-only** on the web container at `/var/lib/siamsil/songs`. No data is copied into the image, added to Git, placed in the frontend's public directory, sent to CI or included in the public data bundle. The volume is empty by default; all song file environment variables are unset and preview activation is false by default. The existing HTTPS source remains supported for deployments that already configure it; do not configure it alongside a mounted source.

### Owner-operated provisioning and activation

1. On a trusted owner-controlled machine, run the extraction and structuring commands above (or reuse an existing structured file after verifying its provenance and integrity). Do not run private content through agent sessions, CI, public hosting, or external AI services. Keep the file outside the checkout. For approved-only mode, run the owner review workflow and use `reviewed.jsonl` from `apply-review` — not the stripped public JSON export. Preview mode uses `draft.jsonl`, with every unreviewed song labelled as such. Neither mode includes index, rejected, or held records.
2. After reviewing the code and deploying the inactive configuration to an authorized environment, locate the actual project-scoped volume on the trusted Docker host. For example, obtain the matching web container ID using Coolify and run:
   
   ```bash
   docker inspect --format '{{range .Mounts}}{{if eq .Destination "/var/lib/siamsil/songs"}}{{.Name}} {{.RW}}{{end}}{{end}}' WEB_CONTAINER_ID
   ```
   
   Verify this returns the intended `siamsil_songs` volume with `false` for read-write. Do not guess the volume name or overwrite an unrelated volume. Securely provision the selected JSONL directly into the volume using an owner-controlled host process with read access for the unprivileged web container user and no unnecessary host permissions. Prefer an immutable filename for each release. Back up privately. No lyrics should appear in command output or logs.
3. Compute the SHA-256 of the exact mounted bytes on the trusted host (e.g. `sha256sum /secure/draft.jsonl`, or `shasum -a 256 /secure/draft.jsonl` on macOS); verify after copying. Use the digest for the runtime setting. Do not use a hash of the original PDF, a different export, or an unverified file.
4. Before exposing preview or reviewed content, confirm the grant's display-only terms and approve activation; configure and test edge rate controls for `/api/songs` on both public domains. Do not rely on the separate Python API rate limiter to protect this Next.js route. Single-song delivery does not prevent scraping. Use private staging first. Keep the data release workflow paused.
5. For owner-authorized **unreviewed preview**, set these Coolify **runtime** variables, then redeploy:
   
   ```dotenv
   SIAMSIL_SONGS_PREVIEW_FILE=/var/lib/siamsil/songs/draft.jsonl
   SIAMSIL_SONGS_REVIEWED_FILE=
   SIAMSIL_SONGS_FILE_SHA256=REPLACE_WITH_ACTUAL_64_HEX_DIGEST
   SIAMSIL_SONGS_PREVIEW_PUBLIC_APPROVED=true
   ```
   
   For **approved-only** mode instead:
   
   ```dotenv
   SIAMSIL_SONGS_PREVIEW_FILE=
   SIAMSIL_SONGS_REVIEWED_FILE=/var/lib/siamsil/songs/reviewed.jsonl
   SIAMSIL_SONGS_FILE_SHA256=REPLACE_WITH_ACTUAL_64_HEX_DIGEST
   SIAMSIL_SONGS_PREVIEW_PUBLIC_APPROVED=false
   ```
   
   No `NEXT_PUBLIC_` variables or build secrets are needed. Leave any HTTPS catalog URL unset when using the mount. The loader checks the production mount location, SHA-256, size and JSONL records; conflicting sources, corrupt data or missing approval evidence fail closed. The preview flag is separate operational authorization, not a textual review.
6. Verify the `/songs` UI on desktop and mobile using the selected catalog (owner only for private staging). Check count against the selected eligible records, title and number search, one-song detail, stanza breaks and the unreviewed label; use a known rejected ID to verify it returns 404. Check that the list omits lyrics, no-store headers are present, no private notes or approval identities are returned, and edge rate controls work. Never paste lyrics into CI or issue logs. Verify dictionary, Bible and Translate still work.
7. Rollback/disable: clear both song file paths and the pin, set preview approval false, ensure no remote catalog URL is configured, and redeploy. Confirm the reader exposes no songs. Retain the volume securely for owner review; do not delete data automatically.

Production mount and edge behavior need validation on the deployment host. The automated tests use only invented placeholder text.
