import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

import { groupSavedPages, savedLabel } from "./offline.ts";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

type Rules = {
  strategy: (request: { url: string; method: string; mode: string; origin: string; rsc?: boolean }) => string;
  staticFilesIn: (html: string) => string[];
  titleOf: (html: string) => string;
  PRECACHE_PAGES: string[];
  MAX_PAGES: number;
  PAGE_CACHE: string;
};

// The service worker's rules run in a plain script context, as in the browser.
const sandbox: { self: { SiamsilOffline?: Rules }; URL: typeof URL } = { self: {}, URL };
runInNewContext(read("public/sw-rules.js"), sandbox);
const rules = sandbox.self.SiamsilOffline!;
const origin = "https://siamsil.org";
const page = (path: string) => ({ url: origin + path, method: "GET", mode: "navigate", origin });

test("visited pages are kept for offline reading, live first", () => {
  for (const path of ["/", "/bible?v=tdb&book=40&chapter=5", "/zomidictionary?q=water", "/workspace", "/offline"]) assert.equal(rules.strategy(page(path)), "page", path);
});

test("private areas, API data, other sites and anything sent to the server are never stored", () => {
  for (const path of ["/studio", "/studio/suggestions", "/signin", "/profile"]) assert.equal(rules.strategy(page(path)), "none", path);
  assert.equal(rules.strategy({ url: `${origin}/api/v1/dictionary?q=a`, method: "GET", mode: "cors", origin }), "none");
  assert.equal(rules.strategy({ url: `${origin}/api/songs?id=1`, method: "GET", mode: "cors", origin }), "none");
  assert.equal(rules.strategy({ url: "https://api.example.org/x", method: "GET", mode: "cors", origin }), "none");
  assert.equal(rules.strategy({ ...page("/zomidictionary"), method: "POST" }), "none");
  assert.equal(rules.strategy({ url: `${origin}/bible?_rsc=abc`, method: "GET", mode: "cors", origin }), "none", "Next.js page data");
  assert.equal(rules.strategy({ url: `${origin}/bible`, method: "GET", mode: "cors", origin, rsc: true }), "none");
  assert.equal(rules.strategy({ url: `${origin}/sw.js`, method: "GET", mode: "no-cors", origin }), "none");
});

test("build files are saved once; images and fonts are refreshed in the background", () => {
  assert.equal(rules.strategy({ url: `${origin}/_next/static/chunks/abc.js`, method: "GET", mode: "no-cors", origin }), "static");
  assert.equal(rules.strategy({ url: `${origin}/icons/icon-192.png`, method: "GET", mode: "no-cors", origin }), "asset");
  assert.equal(rules.strategy({ url: `${origin}/_next/static/media/font.woff2`, method: "GET", mode: "cors", origin }), "static");
});

test("the Offline page, Home and Workspace are saved at install, and at most 80 pages are kept", () => {
  assert.deepEqual([...rules.PRECACHE_PAGES], ["/offline", "/literature", "/workspace"]);
  assert.equal(rules.MAX_PAGES, 80);
  assert.deepEqual([...rules.staticFilesIn('<script src="/_next/static/chunks/a.js"></script><link href="/_next/static/css/b.css"><script src="/_next/static/chunks/a.js">')], ["/_next/static/chunks/a.js", "/_next/static/css/b.css"]);
  assert.equal(rules.titleOf("<title>Matthew 5 — Zomi Bible (TDB) | Siamsil</title>"), "Matthew 5 — Zomi Bible (TDB)");
});

test("the service worker's cache name and version match its rules", () => {
  assert.match(read("public/sw.js"), /importScripts\("\/sw-rules\.js"\)/);
  assert.match(rules.PAGE_CACHE, /^siamsil-pages-v\d+$/);
});

test("saved pages are listed in groups with readable names, without the Offline page", () => {
  const groups = groupSavedPages([
    { href: "/offline", title: "Available offline | Siamsil" },
    { href: "/", title: "Siamsil Literature — Language, books and knowledge" },
    { href: "/bible?v=tdb&book=40&chapter=5", title: "Matiu 5 — Zomi Bible (TDB) | Siamsil" },
    { href: "/zomidictionary?q=water", title: "Dictionary | Siamsil" },
    { href: "/bible?v=tdb&book=40&chapter=6", title: "Matiu 6 — Zomi Bible (TDB) | Siamsil" },
  ]);
  assert.deepEqual(groups.map(({ title }) => title), ["Bible", "Dictionary and Translate", "Other pages"]);
  assert.deepEqual(groups[0].pages.map(({ label }) => label), ["Matiu 6 — Zomi Bible (TDB)", "Matiu 5 — Zomi Bible (TDB)"], "newest first");
  assert.equal(groups[1].pages[0].label, "“water” in the Dictionary");
  assert.ok(!groups.some((group) => group.pages.some(({ href }) => href === "/offline")));
  assert.equal(savedLabel({ href: "/about", title: "" }), "/about");
  assert.equal(savedLabel({ href: "/x", title: "Rock &amp; Roll &#x27;s | Siamsil" }), "Rock & Roll 's");
});

test("installable: the manifest, its icons, and a service worker that is never cached by the browser", () => {
  const manifest = read("app/manifest.ts");
  for (const icon of ["icon-192.png", "icon-512.png", "maskable-512.png"]) {
    assert.match(manifest, new RegExp(icon));
    assert.ok(existsSync(join(root, "public/icons", icon)), icon);
  }
  assert.ok(existsSync(join(root, "public/icons/apple-touch-icon.png")));
  assert.match(manifest, /display: "standalone"/);
  assert.match(read("next.config.ts"), /no-cache, no-store, must-revalidate/);
  assert.match(read("components/ServiceWorkerRegister.tsx"), /NODE_ENV !== "production"/, "development is never cached");
});
