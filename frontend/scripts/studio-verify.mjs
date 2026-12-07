// Security checks for the owner's Studio against a RUNNING local stack: the Studio on :3070, the API on :8001 and the mock
// OIDC provider on :9100, with the synthetic data from backend/scripts/seed_synthetic_review_data.py (see
// docs/OWNER_STUDIO_FRONTEND.md for the exact commands). It signs in through the real flow, then tries to misuse it.
// Run it on a freshly seeded database: the decision checks change the seeded senses. Exit code 1 if any check fails. Local use only: it talks to localhost and never touches real data.
// Security checks against running Studio (3070), API (8001) and mock provider (9100).
const BASE = "http://127.0.0.1:3070";
const out = []; const check = (name, ok, extra = "") => { out.push(`${ok ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`); };
const priv = (r) => r.headers.get("cache-control") === "no-store, private" && /noindex/.test(r.headers.get("x-robots-tag") ?? "") && r.headers.get("referrer-policy") === "no-referrer";

async function signIn() {
  // follow redirects manually, carrying cookies
  let jar = {}; let url = `${BASE}/studio/login`;
  for (let i = 0; i < 6; i++) {
    const r = await fetch(url, { redirect: "manual", headers: { cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ") } });
    for (const c of r.headers.getSetCookie()) { const [kv] = c.split(";"); const [k, v] = kv.split("="); jar[k] = v; }
    const loc = r.headers.get("location"); if (!loc) return { jar, final: r };
    url = new URL(loc, url).toString();
  }
  return { jar, final: null };
}
const cookieHeader = (jar) => Object.entries(jar).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join("; ");

// The sign-in routes share one rate limit (20 a minute, RC-6), so the sections that sign in start in a fresh window.
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const freshWindow = () => sleep(61_000);

// 1 unauthenticated
let r = await fetch(`${BASE}/studio`, { redirect: "manual" });
check("unauthenticated /studio redirects to login", r.status === 302 && r.headers.get("location")?.endsWith("/studio/login"));
r = await fetch(`${BASE}/studio/api/summary`);
check("unauthenticated API is 401 JSON, private headers", r.status === 401 && priv(r) && (await r.json()).error.code === "session_expired");
r = await fetch(`${BASE}/studio/api/senses?limit=5`, { headers: { cookie: "__Host-siamsil-studio=" + "A".repeat(43) } });
check("unknown session id is 401", r.status === 401);
r = await fetch(`${BASE}/studio/api/senses?limit=5`, { headers: { cookie: "__Host-siamsil-studio=not-a-valid-id" } });
check("malformed session id is 401", r.status === 401);

// 2 public API rewrite
r = await fetch(`${BASE}/api/v1/owner/dictionary/summary`, { headers: { authorization: "Bearer x" } });
check("owner API is not reachable through the public /api rewrite", r.status === 404 && priv(r));

// 3 sign in
const { jar, final } = await signIn();
const session = jar["__Host-siamsil-studio"];
check("sign-in gives an opaque 43-character session id", typeof session === "string" && session.length === 43 && !session.includes("."), `final ${final?.status}`);
const h = { cookie: cookieHeader(jar) };
r = await fetch(`${BASE}/studio/api/summary`, { headers: h });
const summary = await r.json();
check("signed-in summary works through the BFF", r.status === 200 && summary.senses > 0 && priv(r));
r = await fetch(`${BASE}/studio/api/senses/ZS-800001`, { headers: h });
const one = await r.json();
check("detail has no raw payload", r.status === 200 && !("raw" in one) && !JSON.stringify(one).includes("synthetic\":true"));
check("BFF never exposes the token", !JSON.stringify(one).includes("eyJ"));

// 4 inputs
for (const [name, path] of [["text in query", "/studio/api/senses?q=hello"], ["unknown param", "/studio/api/senses?x=1"], ["bad id", "/studio/api/senses/not-an-id"], ["unknown id", "/studio/api/senses/ZS-999999"]]) {
  r = await fetch(`${BASE}${path}`, { headers: h }); const t = await r.text();
  check(`${name} refused without echo`, [404, 422].includes(r.status) && !t.includes("hello") && priv(r), `status ${r.status}`);
}
r = await fetch(`${BASE}/studio/api/senses?limit=999`, { headers: h }); const big = await r.json();
check("an oversized limit is clamped to 100", r.status === 200 && big.items.length <= 100);
r = await fetch(`${BASE}/studio/api/senses?limit=abc`, { headers: h }); check("a non-numeric limit is refused", r.status === 422);
// 5 CSRF on POST search
const body = JSON.stringify({ q: "placeholder" });
const post = (headers) => fetch(`${BASE}/studio/api/senses/search`, { method: "POST", body, headers: { ...h, "content-type": "application/json", ...headers } });
r = await post({}); check("search POST without custom header or Origin is refused", r.status === 403);
r = await post({ "x-studio-request": "1" }); check("search POST without Origin is refused", r.status === 403);
r = await post({ "x-studio-request": "1", origin: "https://evil.example" }); check("search POST from another origin is refused", r.status === 403);
r = await post({ "x-studio-request": "1", origin: BASE }); const found = await r.json();
check("search POST from this origin works", r.status === 200 && found.items.length > 0 && priv(r));
r = await fetch(`${BASE}/studio/api/senses/search`, { method: "POST", body: JSON.stringify({ q: "a" }), headers: { ...h, "content-type": "application/json", "x-studio-request": "1", origin: BASE } });
check("one-character search is refused", r.status === 422);
r = await fetch(`${BASE}/studio/api/senses/search?q=placeholder`, { method: "POST", body, headers: { ...h, "content-type": "application/json", "x-studio-request": "1", origin: BASE } });
check("search text in the URL is refused", r.status === 422);

// 6 logout kills the session on the server
r = await fetch(`${BASE}/studio/logout`, { method: "POST", headers: { ...h, "x-studio-request": "1" } });
check("logout without Origin is refused and the session survives", r.status === 403);
r = await fetch(`${BASE}/studio/api/summary`, { headers: h }); check("session still alive after refused logout", r.status === 200);
r = await fetch(`${BASE}/studio/logout`, { method: "POST", headers: { ...h, "x-studio-request": "1", origin: BASE } });
check("logout is 204 and clears the cookie", r.status === 204 && /Max-Age=0/i.test(r.headers.get("set-cookie") ?? ""));
r = await fetch(`${BASE}/studio/api/summary`, { headers: h });
check("a copied cookie is dead after logout (server-side revocation)", r.status === 401);

// 7 callback abuse
await freshWindow();
r = await fetch(`${BASE}/studio/callback?code=abc&state=def`, { redirect: "manual" });
check("callback without a flow is refused", r.status === 403 && priv(r));
const flow = await fetch(`${BASE}/studio/login`, { redirect: "manual" });
const flowCookie = flow.headers.getSetCookie().find((c) => c.startsWith("__Host-siamsil-studio-flow="));
check("flow cookie is HttpOnly, Secure, SameSite=Lax", /HttpOnly/i.test(flowCookie) && /Secure/i.test(flowCookie) && /SameSite=lax/i.test(flowCookie), flowCookie.replace(/=[^;]+/, "=…"));
const auth = new URL(flow.headers.get("location"));
check("authorization request uses S256 PKCE, state and nonce", auth.searchParams.get("code_challenge_method") === "S256" && auth.searchParams.get("state")?.length >= 20 && auth.searchParams.get("nonce")?.length >= 20 && !auth.search.includes("verifier"));
r = await fetch(`${BASE}/studio/callback?code=abc&state=WRONG`, { redirect: "manual", headers: { cookie: flowCookie.split(";")[0] } });
check("callback with the wrong state is refused", r.status === 403);
r = await fetch(`${BASE}/studio/callback?code=abc&state=${auth.searchParams.get("state")}`, { redirect: "manual", headers: { cookie: flowCookie.split(";")[0] } });
check("the flow is single use (state was consumed by the failed attempt)", r.status === 403);

// 8 two tabs signing in at once: each callback finds its own flow
{
  const cookies = {};
  const take = (r) => { for (const c of r.headers.getSetCookie()) { const [kv] = c.split(";"); const [k, ...v] = kv.split("="); cookies[k] = v.join("="); } };
  const header = () => Object.entries(cookies).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join("; ");
  const start = async () => { const r = await fetch(`${BASE}/studio/login`, { redirect: "manual", headers: { cookie: header() } }); take(r); return r.headers.get("location"); };
  const authorize = async (url) => { const r = await fetch(url, { redirect: "manual" }); return new URL(r.headers.get("location")); };
  const tabA = await start(); const tabB = await start();
  check("a second login adds its flow beside the first", (cookies["__Host-siamsil-studio-flow"] ?? "").split(".").length === 2);
  const backA = await authorize(tabA); const backB = await authorize(tabB);
  const finish = async (back) => { const r = await fetch(`${BASE}${back.pathname}${back.search}`, { redirect: "manual", headers: { cookie: header() } }); take(r); return r; };
  const rB = await finish(backB); check("the later tab can finish sign-in first", rB.status === 302 && !!cookies["__Host-siamsil-studio"]);
  const sessionB = cookies["__Host-siamsil-studio"]; delete cookies["__Host-siamsil-studio"];
  const rA = await finish(backA); check("the earlier tab can still finish afterwards", rA.status === 302 && !!cookies["__Host-siamsil-studio"]);
  const rReplay = await finish(backA); check("a finished flow cannot be replayed", rReplay.status === 403);
  for (const s of [sessionB, cookies["__Host-siamsil-studio"]]) await fetch(`${BASE}/studio/logout`, { method: "POST", headers: { cookie: `__Host-siamsil-studio=${s}`, "x-studio-request": "1", origin: BASE } });
}
// 9 many login starts neither pile up server memory nor evict the owner: the first ones work, then the route answers 429 with Retry-After
await freshWindow();
{
  let ok = 0, refused = 0, retry = null;
  for (let i = 0; i < 60; i++) { const r = await fetch(`${BASE}/studio/login`, { redirect: "manual" }); if (r.status === 302) ok += 1; if (r.status === 429) { refused += 1; retry = r.headers.get("retry-after"); } }
  check("repeated login starts are limited (20 a minute) with a Retry-After", ok >= 1 && ok <= 20 && refused >= 40 && /^[0-9]{1,2}$/.test(retry ?? ""), `ok=${ok} refused=${refused} retry-after=${retry}`);
}
await freshWindow();
// 10 an oversized search body with no usable Content-Length is refused after authentication, without being buffered
{
  const { jar } = await signIn(); const h = { cookie: cookieHeader(jar) };
  const big = new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('{"q":"' + "x".repeat(50_000) + '"}')); c.close(); } });
  const r1 = await fetch(`${BASE}/studio/api/senses/search`, { method: "POST", body: big, duplex: "half", headers: { ...h, "content-type": "application/json", "x-studio-request": "1", origin: BASE } });
  check("an oversized body without a Content-Length is refused", r1.status === 422);
  const r2 = await fetch(`${BASE}/studio/api/senses/search`, { method: "POST", body: JSON.stringify({ q: "x".repeat(50_000) }), headers: { "content-type": "application/json", "x-studio-request": "1", origin: BASE } });
  check("an unauthenticated oversized body is refused before it is read", r2.status === 401 || r2.status === 422 || r2.status === 413);
  await fetch(`${BASE}/studio/logout`, { method: "POST", headers: { ...h, "x-studio-request": "1", origin: BASE } });
}

// 11 decisions through the BFF: shape, CSRF, idempotency, conflicts, and no way to publish
{
  const { jar } = await signIn(); const h = { cookie: cookieHeader(jar) };
  const detail = async (id) => (await (await fetch(`${BASE}/studio/api/senses/${id}`, { headers: h })).json());
  const decide = (id, body, extra = {}) => fetch(`${BASE}/studio/api/senses/${id}/decision`, { method: "POST", body: JSON.stringify(body), headers: { ...h, "content-type": "application/json", "x-studio-request": "1", origin: BASE, ...extra } });
  const target = "ZS-800030"; // a seeded, untouched sense
  const before = await detail(target);
  const base = { expected_row_version: before.row_version, expected_content_hash: before.content_hash };
  let r = await decide(target, { ...base, action: "approve", idempotency_key: "key-approve-0001" }, { origin: "https://evil.example" });
  check("a decision from another origin is refused", r.status === 403);
  r = await fetch(`${BASE}/studio/api/senses/${target}/decision`, { method: "POST", body: "{}", headers: { ...h, "content-type": "application/json", origin: BASE } });
  check("a decision without the custom header is refused", r.status === 403);
  for (const [name, body] of [["publish", { ...base, action: "publish", idempotency_key: "key-publish-0001" }], ["unknown field", { ...base, action: "approve", idempotency_key: "key-extra-00001", ids: ["ZS-800031"] }], ["reject without a reason", { ...base, action: "reject", idempotency_key: "key-noreason-01" }], ["bad hash", { ...base, expected_content_hash: "nope", action: "approve", idempotency_key: "key-badhash-001" }]]) {
    r = await decide(target, body); const t = await r.text();
    check(`${name} is refused before reaching the API`, r.status === 422 && !t.includes("publish"));
  }
  r = await fetch(`${BASE}/studio/api/senses/${target}/decision?x=1`, { method: "POST", body: JSON.stringify({ ...base, action: "approve", idempotency_key: "key-query-00001" }), headers: { ...h, "content-type": "application/json", "x-studio-request": "1", origin: BASE } });
  check("a decision with a query string is refused", r.status === 422);
  check("nothing was recorded by the refused attempts", (await detail(target)).row_version === before.row_version);
  r = await decide("ZE-800001", { ...base, action: "approve", idempotency_key: "key-entry-000001" }); check("an entry id is not a sense", r.status === 422 || r.status === 404);
  r = await decide(target, { ...base, action: "approve", idempotency_key: "key-approve-0002" }); const first = await r.json();
  check("approve records the decision", r.status === 200 && first.sense?.status === "approved" && first.sense?.approval_currency === "current" && priv(r));
  r = await decide(target, { ...base, action: "approve", idempotency_key: "key-approve-0002" }); const again = await r.json();
  check("the same action key replays the first outcome without writing again", r.status === 200 && again.replayed === true && again.sense.row_version === first.sense.row_version);
  r = await decide(target, { ...base, action: "approve", idempotency_key: "key-approve-0003" }); const stale = await r.json();
  check("an old version is a conflict that names the current version, not text", r.status === 409 && ["version_conflict", "content_conflict"].includes(stale.error.code) && stale.error.details?.[0]?.current_row_version === first.sense.row_version);
  r = await decide(target, { expected_row_version: first.sense.row_version, expected_content_hash: first.sense.content_hash, action: "approve", idempotency_key: "key-approve-0004" }); const twice = await r.json();
  check("approving an already-current approval is refused", r.status === 409 && twice.error.code === "illegal_transition");
  r = await decide(target, { expected_row_version: first.sense.row_version, expected_content_hash: first.sense.content_hash, action: "reject", reason: "synthetic reason", idempotency_key: "key-reject-0001" }); const rej = await r.json();
  check("reject with a reason records it", r.status === 200 && rej.sense.status === "rejected");
  const other = "ZS-800031"; const o = await detail(other);
  r = await decide(other, { expected_row_version: o.row_version, expected_content_hash: o.content_hash, action: "defer", reason: "synthetic", idempotency_key: "key-defer-00001" }); const d = await r.json();
  check("defer with a reason records it", r.status === 200 && d.sense.status === "deferred");
  await fetch(`${BASE}/studio/logout`, { method: "POST", headers: { ...h, "x-studio-request": "1", origin: BASE } });
}

// 12 per-session limits (RC-6): decisions and edits are limited to 30 a minute; reads are counted apart and keep working
{
  const { jar } = await signIn(); const h = { cookie: cookieHeader(jar) };
  const hdr = { ...h, "content-type": "application/json", "x-studio-request": "1", origin: BASE };
  let counted = 0, refused = 0, retry = null;
  for (let i = 0; i < 40; i++) {
    const res = await fetch(`${BASE}/studio/api/senses/ZS-800040/decision`, { method: "POST", headers: hdr, body: JSON.stringify({ action: "approve", expected_row_version: 1, expected_content_hash: "0".repeat(64), idempotency_key: `key-limit-${String(i).padStart(6, "0")}` }) });
    if (res.status === 429) { refused += 1; retry = res.headers.get("retry-after"); check("a limited request is private and generic", priv(res) && (await res.json()).error.code === "rate_limited"); } else counted += 1;
  }
  check("writes are limited to 30 a minute per session, with a Retry-After", counted === 30 && refused === 10 && /^[0-9]{1,2}$/.test(retry ?? ""), `allowed=${counted} refused=${refused} retry-after=${retry}`);
  const read = await fetch(`${BASE}/studio/api/summary`, { headers: h });
  check("a limited write does not stop reads", read.status === 200);
  await fetch(`${BASE}/studio/logout`, { method: "POST", headers: { ...h, "x-studio-request": "1", origin: BASE } });
}

// 13 reader suggestions (SR-3): read-only routes behind the same session, with checked parameters and no echo
{
  const S = `${BASE}/studio/api/suggestions`;
  for (const path of ["", "/groups", "/summary", "/3f2b8c1e-5a47-4d0e-9a1b-0c6d7e8f9a10", "/3f2b8c1e-5a47-4d0e-9a1b-0c6d7e8f9a10/matches"]) {
    r = await fetch(`${S}${path}`);
    check(`unauthenticated suggestions${path ? " " + path.slice(0, 9) : ""} is 401 JSON, private headers`, r.status === 401 && priv(r));
  }
  await freshWindow();
  const { jar } = await signIn(); const h = { cookie: cookieHeader(jar) };
  r = await fetch(`${S}?review_status=pending&limit=50`, { headers: h }); const list = await r.json();
  check("the owner's pending suggestions list works, private, with counts and no token", r.status === 200 && priv(r) && list.items.length > 0 && list.counts.pending > 0 && !JSON.stringify(list).includes("eyJ"));
  check("every item is user_submitted and excluded from training", list.items.every((i) => i.origin === "user_submitted" && i.excluded_from_training === true));
  const crowded = list.items.find((i) => i.crowded);
  check("a source text with many proposals is flagged as crowded", !!crowded && crowded.same_source >= 10);
  r = await fetch(`${S}/groups`, { headers: h }); const groups = await r.json();
  check("groups put the busiest source first", r.status === 200 && groups.groups[0].waiting >= 10 && groups.groups[0].crowded === true);
  r = await fetch(`${S}/summary`, { headers: h }); const sum = await r.json();
  check("the summary is aggregates only and says self-selected", r.status === 200 && /self-selected/i.test(sum.note) && sum.by_system.length > 0 && !("items" in sum));
  const edit = list.items.find((i) => i.kind === "edit");
  r = await fetch(`${S}/${edit.id}`, { headers: h }); const one = await r.json();
  check("detail returns the item, the other proposals and the history", r.status === 200 && one.item.id === edit.id && Array.isArray(one.others) && Array.isArray(one.history));
  r = await fetch(`${S}/${edit.id}/matches`, { headers: h });
  // Without a built language database the lookup is unavailable (503 upstream): the BFF must then answer a generic, private 502.
  const matchBody = await r.json();
  check("stored matches work (a list, possibly empty), or fail with a generic private error when no language database is built",
    (r.status === 200 && Array.isArray(matchBody.matches)) || (r.status === 502 && priv(r) && matchBody.error?.code === "unavailable"), `status ${r.status}`);
  const missing = "3f2b8c1e-5a47-4d0e-9a1b-0c6d7e8f9a10";
  for (const [name, path] of [["text in query", "?q=PLANTEDTEXT"], ["unknown param", "?x=1"], ["unknown status", "?review_status=bogus"], ["bad kind", "?kind=maybe"], ["bad time", "?before=PLANTEDTEXT"], ["a source_text param", "?source_text=PLANTEDTEXT"], ["a non-UUID id", "/PLANTEDTEXT"], ["an id with a path", `/${missing}%2F..%2Fsummary`], ["an unknown id", `/${missing}`], ["an unknown id's matches", `/${missing}/matches`]]) {
    r = await fetch(`${S}${path}`, { headers: h }); const text = await r.text();
    check(`suggestions: ${name} refused without echo`, [404, 422].includes(r.status) && !text.includes("PLANTEDTEXT") && priv(r), `status ${r.status}`);
  }
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    r = await fetch(`${S}/${edit.id}`, { method, headers: { ...h, "content-type": "application/json", "x-studio-request": "1", origin: BASE }, body: method === "DELETE" ? undefined : "{}" });
    check(`suggestions: ${method} is not allowed (read-only)`, r.status === 405);
  }
  r = await fetch(`${BASE}/studio/suggestions`, { headers: h, redirect: "manual" });
  const html = await r.text();
  check("the suggestions page renders for the owner, private and indexed nowhere", r.status === 200 && priv(r) && !html.includes("eyJ"));
  await fetch(`${BASE}/studio/logout`, { method: "POST", headers: { ...h, "x-studio-request": "1", origin: BASE } });
  r = await fetch(`${S}`, { headers: h });
  check("after logout the suggestion routes are 401", r.status === 401);
}

console.log(out.join("\n"));
const failed = out.some((l) => l.startsWith("FAIL"));
console.log(failed ? "SOME FAILED" : "ALL PASSED");
process.exit(failed ? 1 : 0);
