# Owner Review Center — RC-6 hardening and security review

Status: **hardening done. The owner (O01) stated a sign-off on 2026-12-07 (section 4 table); its scope and findings are not documented, so treat the independent review as signed by the owner but not evidenced.** This document records what RC-6 changed, what was measured, a
self-review by the assistant that wrote the Studio (so it is **not independent**), and the packet an independent reviewer needs. The
RC-6 gate in `SZSD_OWNER_REVIEW_CENTER_V1.md` ("review passes") is for a person other than the author, the assistant, to pass; the owner has done so by statement (see the table).

## 1. RC-6 checklist

| Item | State | Evidence |
|---|---|---|
| CSP | Done in RC-4 | nonce and hashes only for scripts, no `unsafe-inline` for scripts (`lib/studio/headers.ts`, `studio-verify.mjs`) |
| Per-session rate limits | **Done here** | `lib/studio/ratelimit.ts`; reads 240/min, search 60/min, decisions and edits 30/min per session; sign-in routes 20/min as a whole; 429 with `Retry-After`; unit tests plus 4 live checks |
| Log-leak test | **Done here** | a static test fails if any Studio file adds a `console` call (the one allowed call logs a stage and a fixed phrase or an error class), uses `sessionStorage`, `indexedDB` or `document.cookie`, or sends the access token anywhere. Mutation-checked (adding a `console.log` fails it) |
| Cache tests | Done earlier, kept | privacy headers on every Studio response, errors included; a test fails if a new handler skips the helpers |
| 150K benchmark | **Run here, recorded below** | `scripts/benchmark_owner_review.py`, synthetic data only |
| Independent security review | **Not done** | packet in section 4; the reviewer is the person the project owner approved (section 5) |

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
| 4 | **Trade-off, resolved by decision D14 (section 5):** because the sign-in limit counts all callers together, someone who can reach the site can use up the 20 attempts and block the owner's sign-in for up to a minute. The Studio is meant to run on a private server, so the practical fix is a network allowlist or VPN in front of it. | Low (availability only) | Resolved by deployment rule D14 |
| 5 | Sessions and limits are in process (D11): a restart signs the owner out and clears the counters, and a second instance would count separately. | Accepted | Documented; the Studio refuses to start in production without `SIAMSIL_STUDIO_PRIVATE_SERVER=true` |
| 6 | `style-src` allows `unsafe-inline` (framework and component styles). Scripts do not. | Low | Accepted; revisit with a style nonce if the framework allows |
| 7 | `connect-src`/`script-src` allow `unsafe-eval` and websockets in development only. | None in production | Checked in `headers.ts` |

No finding allowed an unauthenticated read or write of review data, a decision without confirmation, or publication. The API still refuses
everything the Studio forwards that the owner is not allowed to do; the Studio is not the security boundary.

## 4. Packet for the independent reviewer

Only the person the project owner has approved may do this review. The assistant does not choose, contact or substitute a reviewer.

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
| The project owner (O01), as the reviewer the owner approved | 2026-12-07 | Sign-off **stated by the owner in conversation with the assistant**. What was reviewed, and any findings, were **not provided to the assistant**, so no findings are recorded and none were answered. This entry records the owner's decision to treat the gate as passed; it is not a documented security review. If a written review or findings exist, link or summarise them here. |

## 5. Decision D14: where the Studio runs (taken by the assistant at the owner's request, 2026-12-06)

The project owner left this to the assistant. Decision: **the Studio is reachable only from a private network.** It is never published on the
public site's domain, and no public DNS record points at it.

Required before RC-7 (real data):
1. **One private server** (`SIAMSIL_STUDIO_PRIVATE_SERVER=true`, already enforced at startup). It is reached through a VPN or an identity-aware
   access layer (for example Cloudflare Access or a WireGuard/Tailscale network) or an IP allowlist, at the network edge, not in application code.
2. **No application-level IP allowlist.** Address headers such as `X-Forwarded-For` can be forged unless a trusted proxy sets them, and a wrong
   allowlist would give a false sense of safety. The network edge is the control; the Studio's own checks (sign-in, pinned owner, origin, rate
   limits, CSP) are the second layer.
3. **HTTPS only**, with the redirect URI on that private hostname (the `__Host-` cookie needs it).
4. **The API reachable only from the Studio server** (not from the internet, not through the public site's rewrite; `/api/v1/owner/*` is already refused by the interceptor).
5. **The edge denies everything else.** With that in place, finding 4 (someone using up the shared sign-in limit) can only be done by a person who is already on the private network.

Why not the public site's server: sessions and rate counters are in memory (D11), so the Studio needs exactly one instance; the public site runs
on serverless-style infrastructure that cannot give that. Why not a second public hostname: it would expose the sign-in routes to the internet for no benefit, since there is one user.

This decision changes no code. If the owner prefers a different arrangement, record the change here and have the reviewer re-check section 4, point 7.
