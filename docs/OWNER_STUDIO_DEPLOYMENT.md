# Owner Studio: deployment decisions and setup (D5, D14)

The project owner asked the assistant to decide these on the owner's behalf (2026-12-07). They are recommendations the owner has
adopted by delegation; the owner can change any of them by editing this page. **Nothing here is configured yet**: it needs accounts and
hosting that only the owner can create.

## What is and is not decided

| Item | Status |
|---|---|
| **D5: identity provider** | Decided below: **Auth0 (free plan)**; Zitadel Cloud is the fallback. |
| **D14: where the Studio runs** | Decided in `OWNER_STUDIO_SECURITY_REVIEW_RC6.md` (private network only). The way to do it is decided below: **Tailscale**. |
| **Independent security review** | **Not decidable by the assistant.** It must be done and signed by the person the owner approved. The assistant wrote the Studio, so its own review is not independent and is never recorded as a sign-off. |
| **The pinned owner subject (`SIAMSIL_OWNER_OIDC_SUBJECT`)** | Only exists once the owner's account exists at the provider. |

## D5: the identity provider

**What the Studio needs from a provider** (from `backend/identity/security.py` and `lib/studio/oidc.ts`):
1. Authorization-code flow with PKCE, and an ID token the Studio can verify (RS256 or ES256).
2. An **access token that is a signed JWT** with a configurable **audience** and a stable `sub`, because the API verifies the access token
   itself (issuer, audience, signature, expiry). Providers whose access tokens are opaque cannot be used. **This rules out signing in with Google
   or Apple directly.**
3. Passkey or password-manager support (WCAG 3.3.8), and MFA.
4. One user, no public sign-up, no refresh tokens kept by Siamsil, no cost at this size.

**Decision: Auth0, free plan.** Its free plan covers far more users than one, includes passkeys, and issues JWT access tokens for a custom API
when the request names an audience. **Fallback: Zitadel Cloud** (free tier, passkeys); note that its audience is tied to a project and is
harder to customise, so it needs an extra check of the `aud` value.

**Setup the owner does** (about 20 minutes; confirm each point on the tenant before relying on it):
1. Create an Auth0 tenant; choose a region; turn on MFA and passkeys.
2. Create an **API** whose identifier is the audience, for example `https://api.siamsil.org`. Signing algorithm **RS256**; access-token lifetime
   short (an hour at most); **do not enable refresh tokens** or offline access.
3. Create a **Regular Web Application**. Allowed callback URL: `https://<private-host>/studio/callback` (the Tailscale name below). Allowed
   logout, web origins and CORS origins: none.
4. **Turn off sign-ups** and create exactly one user, the owner, with a passkey. Disable every social and enterprise connection.
5. Note three public values: the **issuer** (`https://<tenant>.<region>.auth0.com/`), the **JWKS URL** (`<issuer>.well-known/jwks.json`) and the
   **audience**; and the client id. The client secret and the user's `sub` (looks like `auth0|…`) stay with the owner.
6. Give those values to the deployment (below). Never paste the client secret into a chat or a repository.

**Check before real use** (the assistant will run these once there is a tenant, with synthetic data): a sign-in returns a JWT access token with
the audience; `jwt.decode` accepts it; a token for another audience is refused; the Studio refuses a different user; logout kills the session.

## D14 implementation: Tailscale

**Decision:** put the Studio server on a **Tailscale** network (WireGuard) and expose it only on its tailnet name (`<host>.<tailnet>.ts.net`),
with HTTPS from `tailscale serve`. No public DNS record, no open port. Only devices the owner has signed in to the tailnet can reach it.

1. Install Tailscale on the server that will run the Studio and on the owner's own devices; sign in with the owner's account and turn on its MFA.
2. Run the Studio (Next.js `start`) bound to `127.0.0.1`; publish it with `tailscale serve --https=443 localhost:<port>`. Use that
   `https://<host>.<tailnet>.ts.net` as the redirect origin in the provider (step 3 above) and in `SIAMSIL_STUDIO_OIDC_REDIRECT_URI`.
3. Run the **private API instance** next to it, also bound to `127.0.0.1`; only the Studio server talks to it.
4. In the tailnet's access rules, allow only the owner's devices to reach that host.

**Why a separate private API instance:** the Review Center is refused in `production` by design (D1), so it runs as `staging` on the private
host, never on the public API. It uses its own database (the real dictionary, once RC-7 starts) and the same code.

### Settings the deployment needs

Private API instance (environment `staging`):
`SIAMSIL_ENVIRONMENT=staging`, `SIAMSIL_DATABASE_URL`, `SIAMSIL_OWNER_REVIEW_ENABLED=true`, `SIAMSIL_OWNER_ROSTER_CODE=O01`,
`SIAMSIL_OWNER_OIDC_SUBJECT=<the owner's sub>`, `SIAMSIL_OWNER_CURSOR_SECRET=<32+ random characters>`, `SIAMSIL_OIDC_ENABLED=true`,
`SIAMSIL_OIDC_ISSUER`, `SIAMSIL_OIDC_AUDIENCE`, `SIAMSIL_OIDC_JWKS_URL` (all HTTPS).

Studio server: `SIAMSIL_STUDIO_ENABLED=true`, `SIAMSIL_STUDIO_PRIVATE_SERVER=true`, `SIAMSIL_STUDIO_API_URL=http://127.0.0.1:<api-port>`,
`SIAMSIL_STUDIO_OIDC_ISSUER`, `SIAMSIL_STUDIO_OIDC_CLIENT_ID`, `SIAMSIL_STUDIO_OIDC_AUDIENCE`, `SIAMSIL_STUDIO_OIDC_REDIRECT_URI`,
`SIAMSIL_STUDIO_OWNER_SUBJECT=<the same sub>`. Secrets go in the host's secret store, never in the repository.

## The independent review

The packet is `OWNER_STUDIO_SECURITY_REVIEW_RC6.md` section 4. The owner gives the approved reviewer that page and read access to the
repository; the reviewer returns written findings and, if there are none open, their name and date for the sign-off table. The assistant
answers each finding in writing and fixes what is accepted. **Only the reviewer's own entry closes the gate.**

## Order of work

1. Owner: create the Auth0 tenant and the Tailscale network (above). 2. Assistant: run the sign-in checks with synthetic data against the real
provider and fix anything found. 3. Reviewer: review. 4. Owner: decide whether to start RC-7 (real data).
