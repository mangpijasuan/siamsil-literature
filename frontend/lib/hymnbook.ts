/** Display-only helpers. Neither the source text nor editorial/rights status is changed. */
export type Song = { id: string; title: string; lyrics?: string; number?: string | number | null; author?: string | null; source?: string | null; reviewed?: boolean };
export type Section = { kind: "verse" | "chorus" | "plain"; marker: string; text: string };
export type SortOrder = "number" | "title";
export type Preferences = { fontSize: number; favorites: string[]; recent: string[] };
export const DEFAULT_PREFERENCES: Preferences = { fontSize: 18, favorites: [], recent: [] };
export const PREFERENCES_KEY = "siamsil.hymnbook.preferences.v2";

export function songNumber(song: Song) {
  return song.number == null ? "" : String(song.number).trim();
}

/** Only explicitly marked sections get labels. Blank lines separate visual blocks; no text is corrected or repeated. */
export function lyricSections(lyrics: string): Section[] {
  const sections: Section[] = [];
  let kind: Section["kind"] = "plain";
  let marker = "";
  let lines: string[] = [];
  function flush() {
    if (marker || lines.length) sections.push({ kind, marker, text: lines.join("\n") });
    kind = "plain";
    marker = "";
    lines = [];
  }
  for (const line of lyrics.replace(/\r\n?/g, "\n").split("\n")) {
    if (!line.trim()) {
      // A blank line immediately after an explicit marker is layout whitespace, not an empty verse.
      if (!marker || lines.length) flush();
      continue;
    }
    const verse = /^([ \t]*[1-9]\d{0,2}[.)])(?:[ \t]+|$)(.*)$/.exec(line);
    const chorus = /^([ \t]*(?:\((?:cho|chorus)\)[ \t]*:?|(?:cho|chorus):))(?:[ \t]+|$)(.*)$/i.exec(line);
    if (verse || chorus) {
      flush();
      const match = (verse ?? chorus)!;
      kind = verse ? "verse" : "chorus";
      marker = match[1].trim();
      if (match[2]) lines.push(match[2]);
    } else {
      lines.push(line);
    }
  }
  flush();
  return sections;
}

export function orderedSongs(songs: readonly Song[], order: SortOrder): Song[] {
  if (order === "title") return [...songs].sort((a, b) => a.title.localeCompare(b.title, "en", { sensitivity: "base", numeric: true }));
  const numeric = (song: Song) => /^\d+$/.test(songNumber(song)) ? Number(songNumber(song)) : Infinity;
  // Stable sort: duplicate numbers and unnumbered entries retain the catalog order.
  return [...songs].sort((a, b) => {
    const x = numeric(a), y = numeric(b);
    return x === y ? 0 : x < y ? -1 : 1;
  });
}

export function adjacentSongs(songs: readonly Song[], id: string) {
  const index = songs.findIndex(song => song.id === id);
  return { index, previous: index > 0 ? songs[index - 1] : undefined, next: index >= 0 ? songs[index + 1] : undefined };
}

function ids(value: unknown, limit: number): string[] {
  return Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === "string" && id.length > 0 && id.length <= 256))].slice(0, limit) : [];
}

export function parsePreferences(value: string | null): Preferences {
  try {
    const saved: unknown = JSON.parse(value ?? "null");
    if (!saved || typeof saved !== "object") return DEFAULT_PREFERENCES;
    const item = saved as Partial<Preferences>;
    return {
      fontSize: typeof item.fontSize === "number" && Number.isFinite(item.fontSize) ? Math.min(32, Math.max(15, Math.round(item.fontSize))) : 18,
      favorites: ids(item.favorites, 1000),
      recent: ids(item.recent, 30),
    };
  } catch { return DEFAULT_PREFERENCES; }
}

export function markRecent(preferences: Preferences, id: string): Preferences {
  return { ...preferences, recent: [id, ...preferences.recent.filter(item => item !== id)].slice(0, 30) };
}
export function toggleFavorite(preferences: Preferences, id: string): Preferences {
  return { ...preferences, favorites: preferences.favorites.includes(id) ? preferences.favorites.filter(item => item !== id) : [id, ...preferences.favorites].slice(0, 1000) };
}
