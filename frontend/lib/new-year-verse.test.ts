import assert from "node:assert/strict";
import { test } from "node:test";
import { canExportText, chooseVersion, findVerse, parseSelection, pickReference, REFERENCES, versePath } from "./new-year-verse.ts";

const web = { id: "web", language_iso: "eng", rights_source: "bible_web", name: "World English Bible", abbreviation: "WEB" };
const tdb = { id: "tdb", language_iso: "ctd", rights_source: "bible_tdb", name: "Tedim", abbreviation: "TDB" };
test("curated references contain no text and draws exclude the immediately previous reference", () => {
  assert.equal(new Set(REFERENCES.map(item => item.id)).size, REFERENCES.length);
  assert.equal(pickReference(undefined, () => 0).id, REFERENCES[0].id);
  assert.notEqual(pickReference(REFERENCES[0].id, () => 0).id, REFERENCES[0].id);
  assert.ok(REFERENCES.every(item => item.chapter > 0 && item.verse > 0));
});
test("shared links restore exact reference and edition, rejecting unknown reference IDs", () => {
  const selected = parseSelection("zomi", "psalm-23-1", "tdb")!;
  assert.equal(versePath(selected, "tdb"), "/bible/new-year?lang=zomi&ref=psalm-23-1&v=tdb");
  assert.equal(parseSelection("zomi", "not-a-reference", "tdb"), null);
  assert.equal(parseSelection("english", "psalm-23-1", "<invalid>")?.versionId, undefined);
});
test("select only matching language, prefer Tedim, never silently replace a requested version", () => {
  assert.equal(chooseVersion([web, tdb], "zomi")?.id, "tdb");
  assert.equal(chooseVersion([tdb, web], "english")?.id, "web");
  assert.equal(chooseVersion([web], "zomi"), undefined);
  assert.equal(chooseVersion([web, tdb], "zomi", "missing"), undefined);
  assert.equal(chooseVersion([web, tdb], "zomi", "web"), undefined);
});
test("retain exact verse text and source label, including a combined verse", () => {
  const merged = { verse: 10, label: "10–11", text: "Synthetic unmodified text." };
  assert.equal(findVerse([merged], 11), merged);
  assert.equal(findVerse([merged], 12), undefined);
  assert.equal(findVerse([{ verse: 10, label: "10", text: " " }], 10), undefined);
});
test("only verified WEB source identity permits text downloads; everything else is reference only", () => {
  assert.equal(canExportText(web), true);
  assert.equal(canExportText(tdb), false);
  assert.equal(canExportText({ ...web, rights_source: null }), false);
  assert.equal(canExportText({ ...web, rights_source: "unknown" }), false);
  assert.equal(canExportText({ ...tdb, rights_source: "bible_web" }), false);
});
