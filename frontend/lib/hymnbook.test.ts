import { test } from "node:test";
import assert from "node:assert/strict";
import { adjacentSongs, DEFAULT_PREFERENCES, lyricSections, markRecent, orderedSongs, parsePreferences, toggleFavorite } from "./hymnbook.ts";

test("explicit verse and chorus markers create separate sections without changing lyric words", () => {
  const text = "\r\n1. Synthetic first line\r\nSynthetic continuation\r\n\r\n(Cho) Synthetic refrain\r\n  Synthetic second line\r\n2. Synthetic last verse\r\n";
  assert.deepEqual(lyricSections(text), [
    { kind: "verse", marker: "1.", text: "Synthetic first line\nSynthetic continuation" },
    { kind: "chorus", marker: "(Cho)", text: "Synthetic refrain\n  Synthetic second line" },
    { kind: "verse", marker: "2.", text: "Synthetic last verse" },
  ]);
});
test("unmarked, ambiguous or embedded numbers remain plain text; no guessed verse or chorus", () => {
  assert.deepEqual(lyricSections("An unnumbered passage\nA line with (Cho) in the middle\n1.23 is a value\n\nChorus without punctuation"), [
    { kind: "plain", marker: "", text: "An unnumbered passage\nA line with (Cho) in the middle\n1.23 is a value" },
    { kind: "plain", marker: "", text: "Chorus without punctuation" },
  ]);
  assert.deepEqual(lyricSections("  \n\n"), []);
});
test("marker-only lines, a missing blank line, uppercase chorus and line breaks are kept", () => {
  assert.deepEqual(lyricSections("3)\n\nSynthetic first\n(CHORUS):\nSynthetic next\n4. Synthetic last"), [
    { kind: "verse", marker: "3)", text: "Synthetic first" },
    { kind: "chorus", marker: "(CHORUS):", text: "Synthetic next" },
    { kind: "verse", marker: "4.", text: "Synthetic last" },
  ]);
  assert.deepEqual(lyricSections("Cho: Synthetic line"), [{ kind: "chorus", marker: "Cho:", text: "Synthetic line" }]);
  assert.deepEqual(lyricSections("1."), [{ kind: "verse", marker: "1.", text: "" }]);
});
const songs = [{ id: "x", title: "Zulu", number: "10" }, { id: "y", title: "Alpha", number: 2 }, { id: "z", title: "Beta" }, { id: "w", title: "Other", number: 2 }];
test("sorts real numeric labels, retaining duplicates and unnumbered songs", () => {
  assert.deepEqual(orderedSongs(songs, "number").map(s => s.id), ["y", "w", "x", "z"]);
  assert.deepEqual(orderedSongs(songs, "title").map(s => s.id), ["y", "z", "w", "x"]);
  assert.equal(songs[0].id, "x");
});
test("navigation follows the complete ordered catalog and stops at both ends", () => {
  const ordered = orderedSongs(songs, "number");
  assert.equal(adjacentSongs(ordered, "y").previous, undefined);
  assert.equal(adjacentSongs(ordered, "y").next?.id, "w");
  assert.equal(adjacentSongs(ordered, "z").next, undefined);
  assert.equal(adjacentSongs(ordered, "missing").next, undefined);
});
test("stored preferences accept only bounded IDs and font size, not titles or lyrics", () => {
  assert.deepEqual(parsePreferences("broken"), DEFAULT_PREFERENCES);
  assert.deepEqual(parsePreferences(JSON.stringify({ fontSize: 99, favorites: ["a", "a", 3, ""], recent: ["b"], lyrics: "synthetic text" })), { fontSize: 32, favorites: ["a"], recent: ["b"] });
  assert.equal(parsePreferences('{"fontSize":1}').fontSize, 15);
  assert.equal(parsePreferences('{"fontSize":"18"}').fontSize, 18);
});
test("favorites toggle and recent history deduplicates and stays bounded", () => {
  const saved = toggleFavorite(DEFAULT_PREFERENCES, "a");
  assert.deepEqual(saved.favorites, ["a"]);
  assert.deepEqual(toggleFavorite(saved, "a").favorites, []);
  let history = DEFAULT_PREFERENCES;
  for (let i = 0; i < 35; i++) history = markRecent(history, String(i));
  assert.equal(history.recent.length, 30);
  assert.deepEqual(markRecent(history, "20").recent.slice(0, 2), ["20", "34"]);
  assert.equal(markRecent(history, "20").recent.length, 30);
  assert.deepEqual(DEFAULT_PREFERENCES.recent, []);
});
