import { createHash } from "node:crypto";
import { open, realpath } from "node:fs/promises";
import { isAbsolute, relative, resolve } from "node:path";
import type { SongRecord } from "./song-preview.ts";

const MAX_BYTES = 8 * 1024 * 1024;
const PRODUCTION_ROOT = "/var/lib/siamsil/songs";
type Mode = "preview" | "reviewed";
type Environment = Record<string, string | undefined>;

function nonempty(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/** The mounted JSONL is the structuring or apply-review output, not the public export. */
export function parseSongFile(text: string, mode: Mode): SongRecord[] {
  const records: SongRecord[] = [];
  const ids = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const value: unknown = JSON.parse(line);
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid catalog record");
    const row = value as Record<string, unknown>;
    if (row.kind === "index_page") continue;
    if (row.kind !== "song") throw new Error("Invalid catalog kind");
    if (mode === "preview" && row.review_status !== "unreviewed") continue;
    if (mode === "reviewed" && row.review_status !== "approved") continue;
    if (mode === "reviewed" && (row.display_permission_verified !== true ||
      !nonempty(row.approved_by) || !nonempty(row.approved_on) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(row.approved_on))) {
      throw new Error("Missing approval evidence");
    }
    if (!nonempty(row.id) || !nonempty(row.title) || !nonempty(row.lyrics) ||
      !nonempty(row.source) || ids.has(row.id)) throw new Error("Invalid or duplicate song");
    ids.add(row.id);
    // Project only reader fields; never pass internal notes, provenance or approval identities.
    records.push({
      id: row.id, title: row.title, lyrics: row.lyrics, source: row.source,
      number: typeof row.number === "number" || typeof row.number === "string" ? row.number : null,
      author: typeof row.author === "string" ? row.author : null,
      review_status: row.review_status,
    });
  }
  if (!records.length) throw new Error("No eligible songs");
  return records;
}

/** Reads only an explicitly selected, integrity-pinned private file in production. */
export async function readMountedSongs(
  env: Environment,
  productionRoot = PRODUCTION_ROOT,
): Promise<SongRecord[] | null> {
  const preview = env.SIAMSIL_SONGS_PREVIEW_FILE;
  const reviewed = env.SIAMSIL_SONGS_REVIEWED_FILE;
  if (!preview && !reviewed) return null;
  if ((preview && reviewed) || env.SIAMSIL_SONGS_API_URL) throw new Error("Conflicting catalog sources");
  const production = env.NODE_ENV === "production";
  const mode = reviewed ? "reviewed" : "preview";
  if (production && mode === "preview" && env.SIAMSIL_SONGS_PREVIEW_PUBLIC_APPROVED !== "true") {
    throw new Error("Preview activation not approved");
  }
  const pin = env.SIAMSIL_SONGS_FILE_SHA256;
  if ((production || pin) && !/^[0-9a-f]{64}$/i.test(pin ?? "")) throw new Error("Missing or invalid catalog pin");
  const path = reviewed || preview!;
  if (production && !isAbsolute(path)) throw new Error("Absolute catalog path required");
  const actual = await realpath(path);
  if (production) {
    const root = await realpath(productionRoot);
    const inside = relative(root, actual);
    if (!inside || inside === ".." || inside.startsWith("../") || isAbsolute(inside) ||
      actual !== resolve(path)) throw new Error("Catalog must be inside private mount");
  }
  const file = await open(actual, "r");
  try {
    const info = await file.stat();
    if (!info.isFile() || info.size > MAX_BYTES) throw new Error("Invalid catalog file");
    const bytes = await file.readFile();
    if (bytes.length > MAX_BYTES) throw new Error("Catalog too large");
    if (pin && createHash("sha256").update(bytes).digest("hex") !== pin.toLowerCase()) {
      throw new Error("Catalog integrity mismatch");
    }
    return parseSongFile(bytes.toString("utf8"), mode);
  } finally {
    await file.close();
  }
}
