# Owner Review Center — RC-6 hardening and security review

Status: **hardening done; the independent security review is NOT done.** This document records what RC-6 changed, what was measured, a
self-review by the assistant that wrote the Studio (so it is **not independent**), and the packet an independent reviewer needs. The
RC-6 gate in `SZSD_OWNER_REVIEW_CENTER_V1.md` ("review passes") stays open until a person or team other than the author has reviewed it.

## 1. RC-6 checklist

| Item | State | Evidence |
|---|---|---|
| CSP | Done in RC-4 | nonce and hashes only for scripts, no `unsafe-inline` for scripts (`lib/studio/headers.ts`, `studio-verify.mjs`) |
| Per-session rate limits | **Done here** | `lib/studio/ratelimit.ts`; reads 240/min, search 60/min, decisions and edits 30/min per session; sign-in routes 20/min as a whole; 429 with `Retry-After`; unit tests plus 4 live checks |
| Log-leak test | **Done here** | a static test fails if any Studio file adds a `console` call (the one allowed call logs a stage and a fixed phrase or an error class), uses `sessionStorage`, `indexedDB` or `document.cookie`, or sends the access token anywhere. Mutation-checked (adding a `console.log` fails it) |
| Cache tests | Done earlier, kept | privacy headers on every Studio response, errors included; a test fails if a new handler skips the helpers |
| 150K benchmark | **Run here, recorded below** | `scripts/benchmark_owner_review.py`, synthetic data only |
| Independent security review | **Not done** | packet in section 4 |

## 2. Benchmark (synthetic, 150,000 entries and 450,000 senses)

Run in the assistant's container (PostgreSQL 16, single local instance, other work running at the same time). Seeding took 29.0 s. These are
measurements, not targets, and they are not production figures.

| Query | Median | Max |
|---|---|---|
| summary (counts) | 106.3 ms | 135.5 ms |
| list, first page of 50 | 11.3 ms | 21.7 ms |
| list, page 50 000 deep (keyset) | 10.8 ms | 12.6 ms |
| list, filter status=draft | 10.1 ms | 11.3 ms |
| search, rare substring | 27.6 ms | 36.1 ms |
| search, common substring | 17.7 ms | 19.2 ms |
| search, Zomi equivalent substring | 64.8 ms | 78.3 ms |
| search, no match | 17.6 ms | 19.1 ms |
| sense detail | 10.3 ms | 15.7 ms |
| sense history | 3.2 ms | 7.5 ms |

## 3. Self-review (not independent)

Read: `lib/studio/{session,oidc,guard,origin,headers,body,query,api,writes,ratelimit}.ts`, the login, callback and logout routes, `proxy.ts`, and the
decision and edit routes.

| # | Finding | Severity | Action |
|---|---|---|---|
| 1 | `/studio/login` is open to anyone and was unlimited. Each call starts a provider discovery call and stores a flow; the store keeps 20 flows, oldest first, so a flood could evict the owner's pending sign-in and make this server call the provider in a loop. | Medium | Fixed: the sign-in routes share a 20-per-minute limit |
| 2 | No throttle on a valid session, so a copied cookie could scrape reads or hammer writes at full speed. | Medium | Fixed: per-session limits, tightest on decisions and edits |
| 3 | The callback refusal wrote the raw request flow cookie back into `Set-Cookie`. | Low | Fixed: only well-formed flow ids are written back |
| 4 | **Trade-off, not fixed:** because the sign-in limit counts all callers together, someone who can reach the site can use up the 20 attempts and block the owner's sign-in for up to a minute. The Studio is meant to run on a private server, so the practical fix is a network allowlist or VPN in front of it. | Low (availability only) | Documented; decision for the operator |
| 5 | Sessions and limits are in process (D11): a restart signs the owner out and clears the counters, and a second instance would count separately. | Accepted | Documented; the Studio refuses to start in production without `SIAMSIL_STUDIO_PRIVATE_SERVER=true` |
| 6 | `style-src` allows `unsafe-inline` (framework and component styles). Scripts do not. | Low | Accepted; revisit with a style nonce if the framework allows |
| 7 | `connect-src`/`script-src` allow `unsafe-eval` and websockets in development only. | None in production | Checked in `headers.ts` |

No finding allowed an unauthenticated read or write of review data, a decision without confirmation, or publication. The API still refuses
everything the Studio forwards that the owner is not allowed to do; the Studio is not the security boundary.

## 4. Packet for the independent reviewer

**Scope:** `frontend/lib/studio/**`, `frontend/app/(studio)/**`, `frontend/components/studio/**`, `frontend/proxy.ts`, and on the API side `backend/owner_review/**`,
`backend/identity/**`, `backend/dictionary/review_repository.py`, `backend/dictionary/decision_machine.py`, migrations 0007–0009.

**How to run it (synthetic data only):** `docs/OWNER_STUDIO_FRONTEND.md`, "Local verification". `node frontend/scripts/studio-verify.mjs` (now takes about
four minutes, because the sign-in rate limit needs fresh windows) and `node --test` in `frontend/`.

**Please look hardest at:**
1. OIDC code flow with PKCE: state, nonce, verifier handling, token verification (algorithms, issuer, audience, expiry), the pinned owner subject.
2. Session handling: id entropy, cookie flags, idle and absolute lifetime, logout revocation, what happens when the API answers 401.
3. CSRF and origin checks on every state-changing route, and the `/api/v1/owner/*` block in `proxy.ts`.
4. Whether any response, log line or error can carry review text, search text, a token or a stack trace.
5. The write path: idempotency keys, optimistic concurrency, the decision state machine, append-only history, and that nothing can publish.
6. Rate limits: can they be bypassed (header spoofing, many sessions), or abused to lock the owner out (finding 4)?
7. Deployment assumptions: one private server, HTTPS only, the API reachable only from the Studio server.

**Out of scope for this review:** real data (RC-7), the public site, the protected data-release workflow (stays paused).

**What counts as passing:** no open high or medium finding, every finding answered in writing, and the reviewer's name and date recorded here.

| Reviewer | Date | Result |
|---|---|---|
| _not yet reviewed_ | | |
