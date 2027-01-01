import assert from "node:assert/strict";
import { test } from "node:test";
import { canExportText, chooseCardVersions, chooseVersion, findVerse, parseSelection, pickReference, PICTURE_VERSION, plainReference, REFERENCES, sharedPath, shortCredit, versePath, withoutBrackets } from "./new-year-verse.ts";

const web = { id: "web", language_iso: "eng", rights_source: "bible_web", name: "World English Bible", abbreviation: "WEB" };
const tdb = { id: "tdb", language_iso: "ctd", rights_source: "bible_tdb", name: "Tedim", abbreviation: "TDB" };
const bjb = { id: "bjb", language_iso: "mya", rights_source: "bible_bjb", name: "Judson", abbreviation: "BJB" };
test("curated references contain no text and draws exclude the immediately previous reference", () => {
  assert.equal(new Set(REFERENCES.map(item => item.id)).size, REFERENCES.length);
  assert.equal(pickReference(undefined, () => 0).id, REFERENCES[0].id);
  assert.notEqual(pickReference(REFERENCES[0].id, () => 0).id, REFERENCES[0].id);
  assert.ok(REFERENCES.every(item => item.chapter > 0 && item.verse > 0));
});
test("shared links restore exact reference and edition, rejecting unknown reference IDs", () => {
  const selected = parseSelection("zomi", "psalm-23-1", "tdb")!;
  assert.equal(versePath(selected), "/bible/new-year?ref=psalm-23-1&lang=zomi&v=tdb");
  assert.equal(versePath(parseSelection(undefined, "psalm-23-1", undefined)!), "/bible/new-year?ref=psalm-23-1");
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
test("one reference gets the three display editions in card order, not a language selection", () => {
  const shared = parseSelection(undefined, "psalm-23-1", undefined)!;
  assert.deepEqual(chooseCardVersions([web, bjb, tdb], shared).map(item => [item.language, item.version?.id]), [
    ["zomi", "tdb"], ["english", "web"], ["burmese", "bjb"],
  ]);
  assert.deepEqual(chooseCardVersions([web, tdb], shared).map(item => item.version?.id), ["tdb", "web", undefined]);
  assert.equal(chooseVersion([{ ...bjb, language_iso: "eng" }], "burmese"), undefined);
  assert.equal(chooseVersion([{ ...bjb, language_iso: "bur" }], "burmese")?.id, "bjb");
  assert.equal(chooseVersion([{ ...bjb, id: "other" }], "burmese"), undefined);
  const tb77 = { ...tdb, id: "tb77" };
  const old = parseSelection("zomi", "psalm-23-1", "tb77")!;
  assert.deepEqual(chooseCardVersions([tdb, web, tb77, bjb], old).map(item => item.version?.id), ["tb77", "web", "bjb"]);
  assert.equal(chooseCardVersions([tdb, web, bjb], old)[0].version, undefined);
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
  assert.equal(canExportText(bjb), false);
  assert.equal(canExportText({ ...web, rights_source: null }), false);
  assert.equal(canExportText({ ...web, rights_source: "unknown" }), false);
  assert.equal(canExportText({ ...tdb, rights_source: "bible_web" }), false);
});

test("the card drops only the brackets around a word, never a word or a mark", () => {
  assert.equal(withoutBrackets("{ Word, } next? { Word, } last."), "Word, next? Word, last.");
  assert.equal(withoutBrackets("a { Word' } b"), "a Word' b");
  for (const text of ["No brackets (here), at all.", "an open { only", ""]) assert.equal(withoutBrackets(text), text);
  const source = "x { Word, } y { Word' } z!";
  assert.equal(withoutBrackets(source).replace(/\s/g, ""), source.replace(/[{}\s]/g, ""));
});
test("the short credit keeps the copyright owner and never drops an unfamiliar © line", () => {
  assert.equal(shortCredit({ ...tdb, copyright: "Tedim (Chin) Bible © Bible Society of Myanmar, 2011. Old and New Testament" }), "TDB © Bible Society of Myanmar, 2011");
  assert.equal(shortCredit({ ...web, copyright: "World English Bible: public domain (eBible.org)." }), "World English Bible · public domain");
  assert.equal(shortCredit({ ...bjb, copyright: "Burmese: Judson Bible Bible without Deuterocanon" }), "Judson");
  assert.equal(shortCredit({ ...tdb, copyright: "Text © 2011 Some Society. Revised 2015" }), "TDB Text © 2011 Some Society. Revised 2015");
  assert.equal(shortCredit({ ...tdb, copyright: "Text © Some Society" }), "TDB Text © Some Society");
  assert.equal(shortCredit({ ...bjb, copyright: null }), "Judson");
});
test("the address given to Facebook changes with the pictures and opens the same verse", () => {
  const selected = parseSelection("zomi", "psalm-23-1", "tdb")!;
  const params = new URL(sharedPath(selected), "https://example.org").searchParams;
  assert.equal(params.get("p"), String(PICTURE_VERSION));
  assert.deepEqual(parseSelection(params.get("lang"), params.get("ref"), params.get("v")), selected);
});
test("every picture can name its verse without an edition's book names", () => {
  for (const item of REFERENCES) assert.match(plainReference(item), new RegExp("^[A-Z][a-z]+ " + item.chapter + ":" + item.verse + "$"));
});
