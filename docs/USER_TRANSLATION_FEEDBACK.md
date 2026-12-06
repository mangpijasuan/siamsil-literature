# Reader feedback on experimental translations

Siamsil Translate lets a reader mark an experimental machine translation **Good** or **suggest an edit**. Both go to one queue for the
project owner. This page records the rules, because the text comes from members of the public.

## What is stored

`POST /api/v1/translate/feedback` adds one row to `user_translation_suggestions`:

- the source text (at most 500 characters), the machine translation that was shown, the reader's proposed text (edits only), the direction,
  the model name and version, and a server-side timestamp (the browser's clock is not trusted);
- `origin = 'user_submitted'`, `review_status = 'pending'`, `excluded_from_training = true`.

No account, name, email, IP address or device identifier is stored. The text is never returned by the endpoint and never written to a log
(the access log records the route and status only).

## What it is not

- **Not a Siamsil translation.** It is a proposal by an unverified member of the public. It is never shown to other readers.
- **Not data.** Nothing is added to the dictionary, the corpus or any dataset. The table check `excluded_from_training IS TRUE` keeps it out
  of training; `origin` can only be `user_submitted`.
- **Not rights clearance.** A reader's text is uncleared. If the owner ever wants to adopt a suggestion, that is a linguistic decision under
  `GOVERNANCE.md` and a separate rights decision under `RIGHTS_POLICY.md`; this queue decides neither.

## Safeguards

- Exact shape only (unknown fields refused); text normalised (NFC, control characters removed) and size-limited, with the same limits in the
  database as checks.
- An edit must carry corrected text and must differ from the machine translation; a Good mark carries no text.
- The same feedback twice is stored once (content hash), so repeating a request adds nothing.
- Ten submissions a minute per address (in addition to the global limit), and a cap of 20,000 waiting items so the queue cannot be used to
  fill the database; over the cap the endpoint answers 503.
- Without a database the endpoint answers 503 and the page says feedback is not available.

## How the owner reads it

`GET /api/v1/owner/translation-suggestions` (owner only, not in the public API description, no-store) lists items by status (default
`pending`) with counts. **Deciding** an item (accept, reject, defer) and a Studio screen for it are not built yet: the queue is read-only
until the owner chooses how adopted corrections should flow into the Standard Form rules.
