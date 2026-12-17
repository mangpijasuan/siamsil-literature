import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { PRODUCT_LINKS } from "./literature.ts";
import { PAGE_INDEX, bibleSearchHref, dictionaryHref, matchPages, moveActive, opensCommandBar, translateHref } from "./commandSearch.ts";

const read = (path: string) => readFileSync(join(import.meta.dirname, "..", path), "utf8");

test("every tool is in the page index, once, with a hint", () => {
  for (const { href } of PRODUCT_LINKS) assert.ok(PAGE_INDEX.some((page) => page.href === href), href);
  assert.equal(new Set(PAGE_INDEX.map(({ href }) => href)).size, PAGE_INDEX.length, "a page appears twice");
  assert.ok(PAGE_INDEX.every(({ hint }) => hint.length > 0), "every page has a hint");
});

test("pages rank by title first, then words in the title, then hints and keywords", () => {
  assert.equal(matchPages("dic")[0].href, "/zomidictionary");
  assert.equal(matchPages("bible")[0].href, "/bible");
  assert.equal(matchPages("hymn")[0].href, "/songs", "keywords find Songs & Hymns");
  assert.equal(matchPages("laisiangtho")[0].href, "/bible", "the Zomi name finds the Bible");
  assert.equal(matchPages("SONGS")[0].href, "/songs", "case does not matter");
  assert.deepEqual(matchPages("qqqzz"), []);
  assert.equal(matchPages("", 3).length, 3, "an empty query lists the first pages");
});

test("⌘K and Ctrl+K open from anywhere; / opens only when not typing", () => {
  assert.ok(opensCommandBar({ key: "k", metaKey: true }, { tagName: "INPUT" }));
  assert.ok(opensCommandBar({ key: "K", ctrlKey: true }, null));
  assert.ok(opensCommandBar({ key: "/" }, { tagName: "BODY" }));
  assert.ok(opensCommandBar({ key: "/" }, { tagName: "INPUT", type: "checkbox" }));
  assert.ok(!opensCommandBar({ key: "/" }, { tagName: "INPUT", type: "search" }));
  assert.ok(!opensCommandBar({ key: "/" }, { tagName: "TEXTAREA" }));
  assert.ok(!opensCommandBar({ key: "/" }, { tagName: "DIV", isContentEditable: true }));
  assert.ok(!opensCommandBar({ key: "/", defaultPrevented: true }, null));
  assert.ok(!opensCommandBar({ key: "k" }, null));
});

test("result links carry the query, and Bible search keeps the version being read", () => {
  assert.equal(dictionaryHref(" water "), "/zomidictionary?q=water");
  assert.equal(dictionaryHref("tui", "ctd-en"), "/zomidictionary?q=tui&dir=ctd-en");
  assert.equal(translateHref("good morning"), "/zomitranslate?q=good+morning");
  assert.equal(bibleSearchHref("itna", "?v=zom&book=40&compare=kjv"), "/bible/search?q=itna&v=zom&compare=kjv");
  assert.equal(bibleSearchHref("love"), "/bible/search?q=love");
});

test("arrow keys wrap around the results", () => {
  assert.equal(moveActive(-1, 4, 1), 0);
  assert.equal(moveActive(-1, 4, -1), 3);
  assert.equal(moveActive(3, 4, 1), 0);
  assert.equal(moveActive(0, 4, -1), 3);
  assert.equal(moveActive(0, 0, 1), -1);
});

test("the command bar is in the header on every page and replaces the Bible-only search box", () => {
  assert.match(read("components/PublicHeader.tsx"), /CommandBar/);
  assert.ok(!read("components/SidebarNav.tsx").includes("bible-header-search"), "the old Bible search box is gone");
  const bar = read("components/CommandBar.tsx");
  assert.match(bar, /role="combobox"/);
  assert.match(bar, /aria-activedescendant/);
  assert.match(bar, /Unreviewed/, "dictionary results keep their review status");
});
