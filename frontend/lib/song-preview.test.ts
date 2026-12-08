import { test } from "node:test";
import { strict as assert } from "node:assert";
import { songPreview } from "./song-preview.ts";
const records = [
  { id: "one", title: "First", lyrics: "Synthetic text one", review_status: "unreviewed" },
  { id: "two", title: "Second", lyrics: "Synthetic text two", review_status: "approved" },
];
test("catalog list never returns lyrics", () => {
  const list = songPreview(records, null);
  assert.equal(JSON.stringify(list).includes("Synthetic text"), false);
  assert.equal(list?.songs?.length, 2);
});
test("single song keeps review status and never returns another song", () => {
  const item = songPreview(records, "one");
  assert.equal(item?.song?.reviewed, false);
  assert.equal(item?.song?.lyrics, "Synthetic text one");
  assert.equal(JSON.stringify(item).includes("Synthetic text two"), false);
  assert.equal(songPreview(records, "two")?.song?.reviewed, true);
  assert.equal(songPreview(records, "missing"), null);
});
