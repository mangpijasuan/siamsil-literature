/** Fixed references only. Scripture text is read from Siamsil's existing display API, never generated. */
export const NEW_YEAR = 2027;
export const REFERENCES = [
  { id: "psalm-23-1", code: "PSA", chapter: 23, verse: 1 },
  { id: "psalm-27-1", code: "PSA", chapter: 27, verse: 1 },
  { id: "psalm-37-5", code: "PSA", chapter: 37, verse: 5 },
  { id: "psalm-46-1", code: "PSA", chapter: 46, verse: 1 },
  { id: "psalm-121-2", code: "PSA", chapter: 121, verse: 2 },
  { id: "proverbs-3-5", code: "PRO", chapter: 3, verse: 5 },
  { id: "isaiah-41-10", code: "ISA", chapter: 41, verse: 10 },
  { id: "joshua-1-9", code: "JOS", chapter: 1, verse: 9 },
  { id: "john-14-27", code: "JHN", chapter: 14, verse: 27 },
  { id: "romans-15-13", code: "ROM", chapter: 15, verse: 13 },
  { id: "philippians-4-13", code: "PHP", chapter: 4, verse: 13 },
  { id: "philippians-4-6", code: "PHP", chapter: 4, verse: 6 },
] as const;
export type VerseRef = (typeof REFERENCES)[number];
export type VerseLanguage = "zomi" | "english";
export type Version = { id: string; language_iso?: string | null; rights_source?: string | null; name: string; abbreviation: string; copyright?: string | null };
export type VerseRow = { verse: number; label: string; text: string };
export type Selection = { language: VerseLanguage; reference: VerseRef; versionId?: string };

export function parseLanguage(value: unknown): VerseLanguage {
  return value === "english" ? "english" : "zomi";
}

export function parseSelection(language: unknown, ref: unknown, version: unknown): Selection | null {
  const reference = REFERENCES.find(item => item.id === ref);
  if (!reference) return null;
  const versionId = typeof version === "string" && /^[a-z0-9_-]{1,32}$/.test(version) ? version : undefined;
  return { language: parseLanguage(language), reference, versionId };
}

export function pickReference(previous?: string, random = Math.random): VerseRef {
  const pool = REFERENCES.filter(item => item.id !== previous);
  const index = Math.min(pool.length - 1, Math.max(0, Math.floor(random() * pool.length)));
  return pool[index] ?? pool[0];
}

export function chooseVersion<V extends Version>(versions: readonly V[], language: VerseLanguage, requested?: string): V | undefined {
  const eligible = versions.filter(item => language === "zomi" ? item.language_iso === "ctd" : item.id === "web" && item.language_iso === "eng");
  if (requested) return eligible.find(item => item.id === requested);
  return eligible.find(item => item.id === (language === "zomi" ? "tdb" : "web")) ?? eligible[0];
}

/** An API response can combine numbered verses. Keep its full text and original label. */
export function findVerse(verses: readonly VerseRow[], verse: number): VerseRow | undefined {
  return verses.find(row => {
    if (!row.text.trim()) return false;
    if (row.verse === verse) return true;
    const range = /^(\d+)\s*[-–]\s*(\d+)$/.exec(row.label.trim());
    return range !== null && Number(range[1]) <= verse && verse <= Number(range[2]);
  });
}

export function versePath(selection: Selection, versionId: string) {
  return "/bible/new-year?" + new URLSearchParams({ lang: selection.language, ref: selection.reference.id, v: versionId }).toString();
}

/** Only the documented public-domain WEB source is approved for full-text graphic export.
 * Other display-cleared Bibles get a reference/link card; missing or unknown rights fail closed. */
export function canExportText(version: Version): boolean {
  return version.id === "web" && version.language_iso === "eng" && version.rights_source === "bible_web";
}
