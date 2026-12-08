# Siamsil Intelligence: multi-provider pilot plan

Status: design and isolated protocol foundation only. No new network transport, endpoint, model routing, RAG, source transfer, cost controls, paid access or production activation is implemented by this change. The current OpenAI development-only translation path and source-retrieval services are unchanged.

## Outcome

Give Siamsil Intelligence and experimental translation an owner-controlled choice of OpenAI, Gemini and Anthropic, using Siamsil-managed retrieval of eligible Standard Form rules, dictionary entries and licensed book/article passages. Dictionary and Bible stay available to guests; do not misrepresent unreviewed model output as verified. Model selection and provider processing must be transparent to users.

## Known starting point

- `services/hosted_mt.py` implements a development-only OpenAI translation request; it does not retrieve SZSF or pass books or dictionaries. `settings.py` prohibits that hosted translation configuration outside development.
- Current SI Chat uses retrieval rather than an LLM conversation. Its displayed history does not supply prior turns to a model.
- `services/provider_protocol.py` specifies provider request and response shapes using synthetic tests only. It does not perform HTTP requests, load secrets, authorize data, meter usage or expose a route.
- `TRANSLATION_COST_PLAN.md`, `EVALUATION_SET_V1.md`, rights records and `intelligence/07-gated-amendment-v1-1.md` retain their existing controls. Owner remains the sole human linguistic reviewer and final approver.

## Implementation phases

1. **Rights and privacy inventory:** classify each source for external LLM transfer to the specific provider, customer use and commercial inference. Owner linguistic approval and display permission do not automatically authorize external processing. Exclude unreviewed corpus rows, private third-party material and frozen evaluation references by default. Keep owner-approved original content and provider output separate and versioned. Verify provider terms, retention, output-use restrictions, plan type and data processing agreement, with a dated record for each provider. Do not send a source if any required right or term is unknown.
2. **Retrieval:** start with deterministic exact matches and a small internal index of owner-reviewed and provider-cleared rules/examples. Apply permissions before retrieval and again before transmission. Attribute snippets, retain standard-version/source IDs and handle withdrawal. Defend against source text that attempts to override system instructions. No source is published, transferred or used to train a model merely by indexing it.
3. **Private development pilot:** implement provider-specific transport behind an explicit local-only flag, with authenticated owner access, separate server-side keys, fixed provider allowlists, timeouts, capped input/output, retry bounds, sanitized errors, no source/secret logging, and no automatic fallback. Use synthetic fixtures first. Before any real calls, enforce consent and rights, reserve cost against concurrency-safe per-request, daily and monthly budgets, and reconcile usage and failures. Configuration/budget failures refuse the call. No keys in Git, chat, browser or logs.
4. **Evaluation:** compare current lookup, each provider alone and each provider with identical eligible SZSF context using owner-reviewed, separately authorized test inputs; never leak frozen references into prompts or retrieval. Track human ratings for meaning, dialect, omissions, additions, terminology and spelling, plus latency, failures, token counts and actual cost. The owner decides which output is accepted; model consensus is not review or a rights decision. Fix quality gates before model selection or any fallback policy.
5. **Release:** implement server-side account entitlements and atomic quotas before paid calls. Keep free stored lookup distinct from AI generation. Show provider, sources, uncertainty and experimental status; provide actionable errors. Add explicit consent for external processing, customer data isolation, observability, rollback, abuse controls and privacy documentation. Pilot under staging with dummy data, then release only when operational, terms and data-rights prerequisites are satisfied.

## Provider reference points (verify again before activation)

- OpenAI Responses API: https://developers.openai.com/api/docs/api-reference/responses/create ; data controls: https://developers.openai.com/api/docs/guides/your-data
- Gemini generateContent: https://ai.google.dev/api/generate-content ; terms: https://ai.google.dev/gemini-api/terms ; pricing and tier treatment: https://ai.google.dev/gemini-api/docs/pricing
- Anthropic Messages API: https://platform.claude.com/docs/en/api/messages/create ; terms and privacy: https://www.anthropic.com/legal/commercial-terms and https://privacy.anthropic.com/

Providers differ in APIs, retention, pricing, regions and permitted data use. Never assume a consumer chat subscription covers API usage or that a free tier has the same data terms as a paid service. No production model or price is selected by this plan.
