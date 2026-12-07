# Plan: the reader-suggestion review screen (Owner Studio)

**Status: SR-1 (storage and the decision rules), SR-2 (the owner read API) and SR-3 (the read-only screen) are built; the rest is still a plan. The decisions in section 8 are still open, and SR-4 needs D15, D17 and D18.**

It covers the owner's screen for the queue created by `POST /api/v1/translate/feedback` (`USER_TRANSLATION_FEEDBACK.md`): reader "Good"
marks and suggested edits on experimental translations. The owner is the sole linguistic authority (`GOVERNANCE.md`), so the screen
helps the owner decide; it decides nothing by itself, and AI does not assist (the v1 rule stands).

## 1. What the screen is for

1. Read a reader's suggested wording next to the machine translation it corrects, and judge it.
2. Record the owner's decision (accept, reject, defer) with a reason, so nothing is lost or decided twice.
3. See, in aggregate, how readers rate each model, to inform which experimental model to keep. **This is a signal, not a quality claim:**
   readers choose themselves, and anyone can submit.

It is **not** a way to publish, to add anything to the dictionary or corpus, or to grant rights. Accepting a suggestion is a linguistic
judgement; rights are decided separately, per use (`RIGHTS_POLICY.md`).

## 2. Where it lives

A second area in the existing Studio, behind the same sign-in, owner check, origin check, rate limits and security headers as the sense
review. Top-level switch: **Senses | Reader suggestions** (a count of pending items on the second tab). Same three-pane pattern, same
status vocabulary (icon plus word, never colour alone), same phone behaviour (one pane at a time with a Back button).

## 3. The screen

**List pane.** Cards, newest first, grouped by source text so several proposals for the same sentence sit together. Each card: the source
text (clipped), kind (Edit / Good), direction, model and version, age, and status. Filters: status (default Pending), kind, direction,
model. A counts strip: pending, accepted, rejected, deferred. No bulk actions, and no "accept all".

**Detail pane.**
- Source text and direction.
- Three columns on desktop, stacked on a phone: **Shown to the reader** (the machine translation), **Reader's suggestion**, and a
  **word-level difference** between the two (reuse the diff already built for sense edits; struck and underlined, not colour alone).
- Model name, version and the server's timestamp.
- **Stored matches for the source text:** a read-only list of dictionary and reviewed-phrase matches with their source and review labels,
  so the owner can compare against what Siamsil already holds. It is a lookup, never an automatic judgement.
- **Other proposals for the same source** (up to ten), so the owner sees agreement or disagreement across readers. Agreement is shown as
  a count and is never treated as evidence on its own: it can be manufactured.
- History: every decision recorded for this item (who, when, reason).

**Decision bar (one confirmation dialog each, exactly like the sense review).**
- **Accept**: "this wording is linguistically acceptable". Optional note. See D15 for what follows.
- **Reject**: reason required, chosen from a short list (wrong, not Tedim, unclear, spam or abuse, duplicate, other) plus free text.
- **Defer**: reason required; leaves the main queue until the owner returns.
- **Remove**: for a suggestion containing personal data. It deletes the text for good and keeps only an audit line with no text (D18).
- **Reopen** a decided item, recorded in its history (needs D13 settled in the same way as for senses).

**Good marks** are not reviewed one by one. They appear only as aggregates in a side panel: per model, version and direction, how many
Good marks and edit suggestions arrived in the last 30 days and in total. The panel states plainly that these are self-selected.

**Shortcuts** reuse the opt-in set from RC-5d (`j`/`k`, `a` opens the Accept dialog, `r`, `d`, `h`); none of them decides without the
confirmation dialog.

## 4. Data and API (what has to be built)

Additive to the existing `user_translation_suggestions` table (migration `0011`):
- `row_version` (optimistic concurrency, as for senses), `decided_at`, `decision_reason_code`, `decision_note` (owner's words, not the reader's).
- **`user_suggestion_decisions`**: an append-only history (same triggers as the other history tables) holding the decision, the reason, the
  owner's roster code, the time, the row version it applied to, and a hash of the proposed text (the text itself is not copied, so
  removing a suggestion for personal data does not leave a copy behind).
- The `owner_actions` idempotency table gains the new action names, so a repeated request is replayed, not applied twice.

Owner-only routes (never in OpenAPI, no-store, no text in URLs or logs), all behind the existing `require_owner`:
- `GET .../translation-suggestions` (exists) gains grouping by source, the model filter and the counts.
- `GET .../translation-suggestions/{id}`: detail, other proposals for the same source, history.
- `GET .../translation-suggestions/{id}/matches`: read-only stored matches for the source text.
- `POST .../translation-suggestions/{id}/decision` with `expected_row_version`, an idempotency key, the action, and the reason.
- `POST .../translation-suggestions/{id}/remove` (deletes the text; keeps the audit line).
- `GET .../translation-suggestions/summary`: the Good-mark aggregates.

Decision rules (a small state machine, tested like the sense one): pending to accepted, rejected or deferred; deferred to accepted or
rejected; reopen returns a decided item to pending. Reject and defer need a reason. A stale version is a 409 that names the current
version only. Nothing the reader wrote is ever returned by an error response.

Studio server: matching routes under `/studio/api/suggestions/**`, with the same exact-shape request checks, body limits, same-origin
and header checks, safe error mapping and per-session rate limits as the sense routes; the privacy and log-leak tests are extended to cover them.

## 5. Safety rules for text from the public

- The reader's text is **untrusted input**: always rendered as plain text (never as HTML), with `lang` set, and long strings wrapped.
- No AI reads, ranks, translates or filters suggestions in v1. No automatic acceptance, ever.
- A suggestion never reaches another reader, a dataset, a model, or the dictionary without a separate, explicit owner action (D15).
- The submission notice promises that suggestions are **not used to train models and are not published**. The screen and any later flow
  must keep that promise; changing it needs a new notice, not a quiet code change.
- Abuse: the existing limits (10 a minute per address, 20,000 waiting) stay. A **Reject: spam or abuse** reason lets the owner see abuse
  levels. If one source text collects an unusual number of proposals, the list shows a warning on that group.

## 6. Accessibility and phones

WCAG 2.2 AA, the same targets as the sense review: keyboard-only completion, focus returned after dialogs, live announcements for
results and conflicts, 44 px touch targets, no horizontal scroll at 320 px, light and dark. Zomi text in `lang="ctd"`; the diff uses
text decoration as well as colour.

## 7. Build order (each step is one pull request, merged only on the owner's say-so)

| Step | Content | Done when |
|---|---|---|
| SR-1 | **Done.** Migration `0011`, decision state machine, history table with append-only guards, idempotency, repository tests | 17 tests on PostgreSQL, five mutations each caught |
| SR-2 | **Done.** Owner read API: grouping, detail, matches, summary; privacy and log-leak tests | owner-only and no-echo tests pass |
| SR-3 | **Done (pending merge).** Studio routes and the list and detail panes (read-only) | browser checks at 1440 and 390 px, axe clean |
| SR-4 | Decision dialogs, reasons, conflicts, shortcuts, Remove | the sense-review verification script extended, all pass |
| SR-5 | Retention job (D17), documentation, and the independent reviewer's pass on the new routes | reviewer's sign-off recorded |
| SR-6 | Only if D15 chooses a downstream flow: the flow itself | a separate plan |

All work uses synthetic text. The real queue is not touched until the private Studio is deployed (`OWNER_STUDIO_DEPLOYMENT.md`).

## 8. Decisions needed from the owner (with the assistant's recommendation)

| # | Question | Recommendation |
|---|---|---|
| **D15** | What does **Accept** lead to? (a) a label only, (b) a prompt to make an edit to the matching dictionary sense, which the owner writes in their own words through the existing edit flow, (c) a candidate Standard Form rule, (d) added to an evaluation set | **(a) for v1.** The owner reads a suggestion and, if useful, writes the correction in their own words through the sense editor. That keeps authorship and rights clean and needs no new pipeline. Revisit after real use. |
| **D16** | The submission notice grants no licence to reuse a reader's wording, and promises no training or publication. Keep it so, or add a licence statement? | **Keep as is.** Treat suggestions as input to the owner's judgement, not as reusable text. Adding a licence needs legal wording and a new notice. |
| **D17** | How long is the text kept? | Rejected: delete the text after 90 days. Deferred and pending: review at 12 months. Accepted: keep while it is the basis of an edit. Always keep a text-free audit line. |
| **D18** | Personal data in a suggestion | Provide **Remove** (deletes the text for good, keeps an audit line). Add a line to the submission notice telling readers it exists. |
| **D19** | Good marks | Aggregates only, with a plain "self-selected" label; never an individual review task. |
| **D20** | Reopen decided items | Allow, recorded in history, settled together with D13 for senses. |
| **D21** | A second reviewer for suggestions | **Not needed** (owner-sole authority, `GOVERNANCE.md`); the independent reviewer checks the software, not the linguistic decisions. |

Until D15 to D18 are answered, SR-1 to SR-3 can go ahead (storage, read-only screen); SR-4 needs D15, D17 and D18.

## 9. What SR-1 built (2026-12-07)

- **Migration `20261207_0011`:** `row_version`, `decided_at`, `decision_reason_code` and `decision_note` on `user_translation_suggestions`, with checks
  (a pending item has no decision time; reason codes come from a fixed list; the version starts at 1); the append-only table
  `user_suggestion_decisions` (update, delete and truncate are refused by the database, as for the other history tables); and `owner_actions`
  widened (`action` to 24 characters, `target_id` to 40, the five `suggestion_*` actions allowed) so the one idempotency table serves both reviews.
  Downgrading is refused by a constraint if any suggestion action was ever recorded there.
- **`owner_review/suggestion_machine.py`:** pending to accepted, rejected or deferred; deferred to accepted or rejected; reopen returns a decided item
  to pending; remove from any state. Reject and defer need a reason from a fixed list; "other" needs a note; a removal takes no note.
- **`owner_review/suggestion_repository.py`:** one decision is one step under a row lock, checked against the version the owner saw (a stale one is a
  conflict naming the current version and state only), written to the history and the audit log together. The history, the audit line and every error
  carry identifiers, states and the owner's own words, never the reader's text. Removing deletes the row, and so the text, for good.
- Nothing is exposed yet: no route, no screen. SR-2 adds the read API and SR-4 the decision route that calls this.

## 10. What SR-2 built (2026-12-07)

All under `/api/v1/owner/translation-suggestions`, behind `require_owner`, read-only (the session is a read-only transaction), no-store, not in OpenAPI.

- `GET ""` gains the `system` (model) filter and, per item, `row_version`, the decision fields, `same_source` (proposals for the same source text still waiting) and `crowded` (10 or more; plan section 5).
- `GET /groups`: the queue grouped by direction and source text, busiest first, with waiting, edit and Good counts and the crowded flag.
- `GET /summary`: Good-mark and edit aggregates per model, the waiting count and the oldest waiting time, with a plain "self-selected readers" note (D19). No individual item.
- `GET /{id}`: the item, the other proposals for the same source text, and the owner's decision history (identifiers, states and the owner's own words only).
- `GET /{id}/matches`: what Siamsil already stores for the source text, by the same local lookup the public search uses, narrowed to a fixed set of fields. The reader's text goes to no outside service.
- An unknown id is a fixed 404 and a malformed id a 422; neither repeats anything sent. The access log records the route template, never the id or any text.
- Tests: 8 new (owner-only on every route, grouping and crowd flag, detail and history scoping, no-echo, matches fields, summary, headers, nothing written); five mutations each caught.

## 11. What SR-3 built (2026-12-07)

- **Page `/studio/suggestions`** (same sign-in, owner check, privacy headers and per-session limits as the sense review). A "Senses | Reader suggestions (n)" switch is in the header of both pages; the count is the number waiting.
- **List pane:** suggestions grouped by source text, newest first, with the crowd warning (10 or more waiting for one source text); filters for status (default Pending), kind and model; a by-model panel with the plain "self-selected readers" note.
- **Detail pane:** source text; what the reader was shown beside the reader's suggestion, with the word-level difference (struck and underlined, not colour alone); the stored matches for the source text; other proposals for the same source (agreement is labelled as no evidence on its own); the decision history. Zomi text carries `lang="ctd"`.
- **Read-only:** no decision buttons; the screen says so. Decisions come in SR-4 and need D15, D17 and D18.
- **Reader text is plain text only** (never HTML), so markup in a suggestion is shown as characters and nothing in it runs.
- **Routes:** `GET /studio/api/suggestions`, `/groups`, `/summary`, `/{id}`, `/{id}/matches`. Filters are a fixed set of checked names, an id must be a lower-case UUID, anything else is refused without being repeated; any other method is 405.
- **Verification (synthetic data from `backend/scripts/seed_synthetic_suggestions.py`, production build):** browser checks at 1440 (light and dark) and 390 px (axe 0 violations, no horizontal scroll, no console errors under the strict CSP, focus returns to the row after Back, markup shown as text, the difference marked by text decoration); the extended `studio-verify.mjs`; 127 frontend unit tests. In the sandbox there is no language database, so the matches lookup answers 503 and the screen shows a plain error; the rendering of matches was checked with a stubbed response, and the lookup itself is covered by the backend tests.
