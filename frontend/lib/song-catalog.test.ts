import { test } from "node:test";
import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseSongFile, readMountedSongs } from "./song-catalog.ts";
import { songPreview } from "./song-preview.ts";

const draft = { kind: "song", id: "one", title: "Placeholder", lyrics: "Synthetic line\nSynthetic second line", source: "Synthetic", review_status: "unreviewed", display_permission_verified: false };
const approved = { ...draft, id: "two", review_status: "approved", display_permission_verified: true, approved_by: "O01", approved_on: "2026-12-17", review_notes: "private marker" };
const lines = (...rows: unknown[]) => rows.map(row => JSON.stringify(row)).join("\n");
const mixed = lines(draft, approved, { ...draft, id: "held", review_status: "held" }, { ...draft, id: "rejected", review_status: "rejected" }, { kind: "index_page" });

test("preview exposes only unreviewed songs and metadata list omits lyrics", () => {
  const records = parseSongFile(mixed, "preview");
  assert.deepEqual(records.map(r => r.id), ["one"]);
  assert.equal(songPreview(records, "one")?.song?.reviewed, false);
  assert.equal(songPreview(records, "one")?.song?.lyrics, draft.lyrics);
  assert.equal(JSON.stringify(songPreview(records, null)).includes("Synthetic line"), false);
  assert.equal(songPreview(records, "rejected"), null);
});
test("reviewed catalog requires evidence and exposes no internal approval details", () => {
  const records = parseSongFile(mixed, "reviewed");
  assert.deepEqual(records.map(r => r.id), ["two"]);
  assert.equal(songPreview(records, "two")?.song?.reviewed, true);
  assert.equal(JSON.stringify(records).includes("private marker"), false);
  assert.equal(JSON.stringify(records).includes("O01"), false);
  assert.throws(() => parseSongFile(lines({ ...approved, display_permission_verified: false }), "reviewed"));
  assert.throws(() => parseSongFile(lines({ ...approved, approved_on: null }), "reviewed"));
});
test("malformed, duplicate and empty catalogs fail closed", () => {
  assert.throws(() => parseSongFile("not JSON", "preview"));
  assert.throws(() => parseSongFile(lines(null), "preview"));
  assert.throws(() => parseSongFile(lines(draft, draft), "preview"));
  assert.throws(() => parseSongFile(lines({ ...draft, title: null }), "preview"));
  assert.throws(() => parseSongFile(lines({ ...draft, review_status: "rejected" }), "preview"));
});
test("production requires explicit preview activation, pin and an in-mount file", async () => {
  const dir = await mkdtemp(join(tmpdir(), "songs-test-"));
  try {
    const root = join(dir, "mount");
    await mkdir(root);
    const path = join(root, "draft.jsonl");
    await writeFile(path, mixed);
    const pin = createHash("sha256").update(mixed).digest("hex");
    const env = { NODE_ENV: "production", SIAMSIL_SONGS_PREVIEW_FILE: path, SIAMSIL_SONGS_FILE_SHA256: pin };
    assert.equal(await readMountedSongs({}, root), null);
    await assert.rejects(readMountedSongs(env, root), /not approved/);
    const active = { ...env, SIAMSIL_SONGS_PREVIEW_PUBLIC_APPROVED: "true" };
    await assert.rejects(readMountedSongs({ ...active, SIAMSIL_SONGS_FILE_SHA256: undefined }, root), /pin/);
    await assert.rejects(readMountedSongs({ ...active, SIAMSIL_SONGS_FILE_SHA256: "0".repeat(64) }, root), /integrity/);
    await assert.rejects(readMountedSongs({ ...active, SIAMSIL_SONGS_REVIEWED_FILE: path }, root), /Conflicting/);
    await assert.rejects(readMountedSongs({ ...active, SIAMSIL_SONGS_API_URL: "https://example.invalid" }, root), /Conflicting/);
    const outside = join(dir, "outside.jsonl");
    await writeFile(outside, mixed);
    const link = join(root, "link.jsonl");
    await symlink(outside, link);
    await assert.rejects(readMountedSongs({ ...active, SIAMSIL_SONGS_PREVIEW_FILE: outside }, root), /private mount/);
    await assert.rejects(readMountedSongs({ ...active, SIAMSIL_SONGS_PREVIEW_FILE: link }, root), /private mount/);
    assert.deepEqual((await readMountedSongs(active, root))?.map(r => r.id), ["one"]);
    assert.deepEqual((await readMountedSongs({ NODE_ENV: "production", SIAMSIL_SONGS_REVIEWED_FILE: path, SIAMSIL_SONGS_FILE_SHA256: pin }, root))?.map(r => r.id), ["two"]);
    await writeFile(path, mixed + "\n");
    await assert.rejects(readMountedSongs(active, root), /integrity/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
test("development preview remains usable with a synthetic local file without a pin", async () => {
  const dir = await mkdtemp(join(tmpdir(), "songs-dev-"));
  try {
    const path = join(dir, "draft.jsonl");
    await writeFile(path, lines(draft));
    assert.equal((await readMountedSongs({ NODE_ENV: "development", SIAMSIL_SONGS_PREVIEW_FILE: path }))?.length, 1);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
