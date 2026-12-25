import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

import { clientAddress } from "./client-address.ts";
import { robotsPolicy, siteUrl } from "./site.ts";
import { PUBLIC_HEADERS, PUBLIC_HEADERS_SOURCE } from "./security-headers.ts";

test("the visitor's address is the first forwarded entry, and only when it looks like an address", () => {
  assert.equal(clientAddress("203.0.113.9"), "203.0.113.9");
  assert.equal(clientAddress(" 2001:db8::1 , 10.0.0.2"), "2001:db8::1");
  for (const bad of [null, undefined, "", "unknown", "a.b\r\nX-Evil: 1", "<script>"]) assert.equal(clientAddress(bad), undefined);
});

test("public pages carry the security headers and the Studio is left to its own stricter ones", () => {
  const names = PUBLIC_HEADERS.map((header) => header.key);
  for (const name of ["Content-Security-Policy", "X-Frame-Options", "X-Content-Type-Options", "Referrer-Policy", "Permissions-Policy"]) assert.ok(names.includes(name), name);
  const covered = new RegExp(`^${PUBLIC_HEADERS_SOURCE}$`);
  for (const path of ["/", "/zomidictionary", "/church-manager/index.html", "/logo.png"]) assert.match(path, covered);
  for (const path of ["/studio", "/studio/api/senses", "/api/v1/owner/dictionary"]) assert.doesNotMatch(path, covered);
});

test("the live image is always built with a public address, or search engines are turned away", () => {
  const dockerfile = readFileSync(new URL("../Dockerfile", import.meta.url), "utf8");
  const fallback = /ENV SIAMSIL_SITE_URL=\$\{SIAMSIL_SITE_URL:-(\S+)\}/.exec(dockerfile)?.[1];
  assert.equal(robotsPolicy(siteUrl(fallback)).rules.allow, "/");
  assert.ok(dockerfile.indexOf("ENV SIAMSIL_SITE_URL=") < dockerfile.indexOf("RUN npm run build"));
});

test("only the page shells have a <main>, so no page ends up with two", () => {
  const root = new URL("../", import.meta.url);
  const files = ["app", "components"].flatMap((folder) => readdirSync(new URL(folder, root), { recursive: true, encoding: "utf8" }).map((file) => `${folder}/${file}`));
  const withMain = files.filter((file) => file.endsWith(".tsx") && !file.includes("studio") && /<main\b/.test(readFileSync(new URL(file, root), "utf8")));
  assert.deepEqual(withMain.sort(), ["app/(company)/page.tsx", "components/SidebarNav.tsx"]);
});
