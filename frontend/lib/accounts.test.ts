import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { ACCOUNTS_AVAILABLE } from "./accounts.ts";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

test("accounts are not available yet, so the pages must not offer to create or use one", () => {
  assert.equal(ACCOUNTS_AVAILABLE, false, "if sign-in now exists, update the test, the sign-in pages and the notices together");
});

test("every place that links to Sign in or Sign up reads the same setting", () => {
  // [file, how many separate Sign in / Sign up groups it renders]
  const places: Array<[string, number]> = [
    ["components/PublicHeader.tsx", 2],      // desktop actions and the phone menu (the one header for every page)
    ["components/HomeFooter.tsx", 1],
  ];
  // The tool rail carries no account links of its own: the shared header does.
  assert.doesNotMatch(read("components/SidebarNav.tsx"), /\/sign(in|up)/, "SidebarNav links to sign-in or sign-up directly");
  for (const [file, groups] of places) {
    const source = read(file);
    assert.match(source, /from "@\/lib\/accounts"/, `${file} does not import the setting`);
    const guards = source.match(/ACCOUNTS_AVAILABLE\s*(\?|&&)/g) ?? [];
    assert.ok(guards.length >= groups, `${file} has ${guards.length} guarded groups, expected ${groups}`);
  }
});

test("while accounts are unavailable the call-to-action is My Workspace, which works today", () => {
  for (const file of ["components/PublicHeader.tsx"]) {
    assert.match(read(file), /My Workspace/, `${file} should offer My Workspace`);
  }
});

test("the sign-in and sign-up pages still exist and still say plainly that accounts are not available", () => {
  const page = read("components/AccountAvailability.tsx");
  assert.match(page, /accounts are not available yet/i);
  assert.match(read("app/(public)/signin/page.tsx"), /AccountAvailability/);
  assert.match(read("app/(public)/signup/page.tsx"), /AccountAvailability/);
});
