import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";

import { SHORT_ADDRESSES, shortAddressRedirects } from "./short-addresses.ts";

test("every short address leads to a page that exists", () => {
  for (const [name, page] of Object.entries(SHORT_ADDRESSES)) {
    const file = page.endsWith(".html") ? `../public${page}` : `../app/(public)${page}/page.tsx`;
    assert.ok(existsSync(new URL(file, import.meta.url)), `${name} -> ${page}`);
  }
});

test("only the short addresses redirect, never the main site or the API", () => {
  const hosts = shortAddressRedirects().map(({ has }) => new RegExp(`^${has[0].value}$`));
  for (const host of ["siamsil.org", "www.siamsil.org", "api.siamsil.org", "bible-siamsil.org", "dictionaryxsiamsil.org"]) assert.ok(!hosts.some((pattern) => pattern.test(host)), host);
  assert.ok(hosts.some((pattern) => pattern.test("laisiangtho.siamsil.org")));
});
