# Applications built on the Siamsil API

Applications such as ZomiGPT use the Siamsil API for dictionary, translation, Bible and assistant results. This page is
what they need to know: how to tell what each result may be used for, and how to identify themselves.

## Permissions on every result

Dictionary entries, translation matches, Siamsil AI sources and Bible versions carry a `permissions` object:

```json
"permissions": { "rights_source": "essential_3000", "external_llm": true, "commercial_inference": true }
```

| Field | Meaning |
|---|---|
| `rights_source` | The source in `data/rights.json` the result comes from (`a+b` when a result combines two, such as a verse shown in a Zomi and an English version). `null` when it cannot be traced to one source. |
| `external_llm` | The text may be sent to a third-party AI provider: an LLM or embedding API such as Gemini or OpenAI. |
| `commercial_inference` | The text may be served through a paid product or API. |

The values come from the owner's recorded decisions in `data/rights.json` (`docs/RIGHTS_POLICY.md`), read live by
`backend/services/source_rights.py`, so a new decision applies without a code change. Anything not cleared, or not
traceable to one register source, is `false`: default deny. A combined result is allowed only if every part is.

**What a partner application must do:** before putting a Siamsil result into a prompt for an outside AI provider, check
`permissions.external_llm`; before showing it in a paid feature, check `permissions.commercial_inference`. Leave out
results where the value is `false`. Show the free, unmodified result to people as Siamsil returns it, with its
verification label. Output from an outside AI is not Siamsil data: it must not be sent back to Siamsil as a correction
or used to train Siamsil models (docs/QUALITY_OPERATOR_ARCHITECTURE.md).

Where the decisions stood on 2026-12-17 (run `python3 ml_pipeline/scripts/rights_policy.py report` for the current state):

| Cleared for `external_llm` and `commercial_inference` | Not cleared (false) |
|---|---|
| Essential 3000, the owner's 48 curated modern senses (`szsd_curated_modern`), World English Bible | Parallel corpus (blocked), Zomi Standard Dictionary, 50K Translation Master, SZSD v4 release, AI-drafted dictionary entries, the owner's Zomi headwords (not yet decided), Haokip–Lind 2011, Bible Society versions (TDB, TB77, FCL, HCL06), KJV, Judson, daily-use phrases |

SZSD v4 rows mix workbook layers with different rights under one label, and the language database does not keep the
layer per row, so they are judged as the release (`szsd_75k_v4`). Since v1.0 each row keeps its layer; a layer whose register record is pinned to a different workbook file than the one released is
labelled not-allowed (`false`) until the owner re-attests that file (`rights_policy.py repin`).

## Partner API keys

Without a key, an application shares the anonymous per-address allowance (`SIAMSIL_RATE_LIMIT_PER_MINUTE`, 120 a minute
on hosted deployments) on the translate, search and assistant routes. Every ZomiGPT user would then come from one
server address and share one visitor's allowance. With a key, the application gets its own allowance.

1. The owner makes a key: `python3 backend/scripts/partner_key.py zomigpt --per-minute 600`. It prints the key once
   and an entry `zomigpt:<sha256>:600`.
2. Add the entry to `SIAMSIL_PARTNER_KEYS` on the API (Coolify: the API service's environment), then redeploy. Several
   partners are comma-separated. Only the SHA-256 of the key is stored.
3. Put the key in the application's server-side environment (never in a browser, an app bundle or a repository) and
   send it on every request as the `X-Siamsil-Key` header.

A request with a key that matches no entry is refused with 401. To revoke a key, remove its entry and redeploy. The
allowance is per route group (dictionary, Bible, translate, search, assistant and so on) and per API process, like the
anonymous limit.

Some routes also hold visitors to a lower limit of their own: Bible search (60 a minute) and experimental translation
(20 a minute). A key's allowance is not cut down to those; it applies in full. Experimental translation still runs at most
two requests at a time for everyone, and answers 503 with `Retry-After` when both slots are busy, so retry after that
delay. Routes that write or sign people in keep their limit for every caller, partners included: translation feedback
(10 a minute), identity (60) and speech (120). The per-address check that runs before sign-in (60 a minute) is also unchanged.
