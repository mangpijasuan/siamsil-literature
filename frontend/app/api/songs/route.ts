import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";
import { songPreview, type SongRecord } from "@/lib/song-preview";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };

/** Read a private catalog on the server only. The preview is opt-in and is never bundled. */
async function readCatalog(): Promise<SongRecord[] | null> {
  const previewFile = process.env.SIAMSIL_SONGS_PREVIEW_FILE;
  if (previewFile) {
    const text = await readFile(previewFile, "utf8");
    return text.split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line) as SongRecord)
      .filter(song => song.kind === "song");
  }
  const endpoint = process.env.SIAMSIL_SONGS_API_URL;
  if (!endpoint) return null;
  const url = new URL(endpoint);
  if (url.protocol !== "https:") throw new Error("HTTPS required");
  const response = await fetch(url, {
    headers: process.env.SIAMSIL_SONGS_API_TOKEN ? { Authorization: `Bearer ${process.env.SIAMSIL_SONGS_API_TOKEN}` } : {},
    cache: "no-store", signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Catalog unavailable");
  const payload: unknown = await response.json();
  if (!payload || typeof payload !== "object" || !("songs" in payload) || !Array.isArray(payload.songs)) throw new Error("Invalid catalog");
  return payload.songs as SongRecord[];
}

export async function GET(request: Request) {
  try {
    const records = await readCatalog();
    if (!records) return NextResponse.json({ songs: [] }, { headers });
    const id = new URL(request.url).searchParams.get("id");
    const result = songPreview(records, id);
    if (!result) return NextResponse.json({ error: "Song not found" }, { status: 404, headers });
    return NextResponse.json(result, { headers });
  } catch {
    return NextResponse.json({ error: "Song catalog unavailable" }, { status: 503, headers });
  }
}
