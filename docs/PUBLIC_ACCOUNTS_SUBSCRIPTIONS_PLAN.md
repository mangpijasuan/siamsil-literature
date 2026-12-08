# Public accounts and AI subscriptions

Status: implementation plan; no public accounts, subscriptions, billing, or enforcement are enabled by this document. Existing free and experimental services retain their present behavior until a release is ready.

## Product boundaries

- The dictionary and Bible remain accessible without signing in. Existing public language, scripture, song, and learning functionality is preserved unless separately changed by the owner.
- Public accounts support identity and, later, cross-device saved items. They are separate from owner/editor privileges; public signup never grants privileged roles.
- AI translation and AI chat are intended to require an active paid entitlement. Distinguish the experimental generative translation endpoint from free stored-translation lookup; do not block free lookup by putting a paywall on the entire translation router. Existing chat functionality must be inventoried before determining which endpoints are paid.
- The owner selected the existing proposed prices: Starter $4.99/month ($49.99/year) and Pro $19.99/month ($199.99/year). These remain informational until real checkout is configured. AI usage limits and which AI capabilities belong to each tier still need definition; keep limits configurable. Define trials, renewal and cancellation terms before purchase is enabled.

## Existing foundation and missing work

The backend can validate configured OIDC bearer tokens and synchronize identities to PostgreSQL; public sign-in/sign-up pages are placeholders. The private Studio session is owner-specific and must remain isolated. The paid-plan cards are informational, and no public checkout, billing subscription state, or customer portal is implemented in this repository. No public authentication, provider deployment or production configuration is assumed.

## Architecture to implement

1. Use a properly configured OIDC provider for public authentication and a server-side browser session. Validate issuer, audience, signature, expiry, state and PKCE; protect cookie sessions against CSRF and session fixation, enforce secure cookie settings, rotation and revocation. Do not expose provider secrets or long-lived tokens to the browser. Preserve owner-only restrictions.
2. Keep an internal user ID and billing customer mapping separate from roles and tokens. Model entitlements as capabilities, not hard-coded plan names: e.g. `ai.translate` and `ai.chat`, with configurable quota, period and validity. Users without a capability remain guests/free users. Define subscription status, expiry, grace-period and cancellation rules before activation.
3. Enforce capability and quota checks at every relevant backend API endpoint before provider execution, including aliases and alternate entry points. UI hiding is not authorization. Fail closed if entitlement state is unavailable; return useful unauthenticated, upgrade, exhausted and retryable errors without revealing account data. Use an atomic reservation/settlement scheme so concurrent AI requests cannot bypass quotas or charge failed requests incorrectly. Control request limits and cost separately.
4. Integrate a payment provider with server-created checkout sessions, authenticated customer portal, signature-verified webhooks, idempotent event processing and replay protection. Reconcile out-of-order/missed events against the provider and record audit events without storing card numbers. A customer cannot choose another account's billing identifier. Test cancellations, failed payments, duplicates, reversals and support recovery in sandbox before production.
5. Make local workspace migration an explicit, reversible, opt-in action after sign-in. Specify conflicts, export, deletion, backups and retention. Do not silently upload browser-local bookmarks, searches, translations or notes. Clearly communicate whether AI input is retained and sent to model providers.
6. Add a pricing page with only approved, real purchasable plans and quotas, with accessible error and disabled states. Keep planned offers labelled until checkout and entitlement checks actually work. Maintain a guest path to Dictionary and Bible.

## Release verification

Use test accounts, fake/sandbox billing and synthetic text. Test guest access; free and paid accounts; each AI and legacy/alias endpoint; expired, canceled and unavailable entitlement states; quota boundaries and concurrent requests; webhook forgery, duplication and out-of-order events; CSRF and cross-user access; owner-only isolation; local-data migration consent; privacy and accessibility; deployment, monitoring and rollback. No production billing secrets, paid checkout, model licensing changes, or access restrictions are enabled by this plan.

Production rollout requires an available identity provider and billing integration, configured secrets, verified model and data rights for paid use, approved limits and terms, a staged deployment, operational reconciliation and user-support procedures. These prerequisites do not require exposing credentials in chat or in the repository.
