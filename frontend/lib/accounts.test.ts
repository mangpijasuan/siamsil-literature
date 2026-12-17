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
    ["components/PublicHeader.tsx", 2],      // desktop actions and the mobile menu
    ["components/SidebarNav.tsx", 2],        // the side menu and the top bar
    ["components/HomeFooter.tsx", 1],
  ];
  for (const [file, groups] of places) {
    const source = read(file);
    assert.match(source, /from "@\/lib\/accounts"/, `${file} does not import the setting`);
    const guards = source.match(/ACCOUNTS_AVAILABLE\s*(\?|&&)/g) ?? [];
    assert.ok(guards.length >= groups, `${file} has ${guards.length} guarded groups, expected ${groups}`);
  }
});

test("while accounts are unavailable the call-to-action is My Workspace, which works today", () => {
  for (const file of ["components/PublicHeader.tsx", "components/SidebarNav.tsx"]) {
    assert.match(read(file), /My Workspace/, `${file} should offer My Workspace`);
  }
});

test("the sign-in and sign-up pages still exist and still say plainly that accounts are not available", () => {
  const page = read("components/AccountAvailability.tsx");
  assert.match(page, /accounts are not available yet/i);
  assert.match(read("app/(public)/signin/page.tsx"), /AccountAvailability/);
  assert.match(read("app/(public)/signup/page.tsx"), /AccountAvailability/);
});
