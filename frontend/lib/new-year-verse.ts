/** Fixed references only. Scripture text is read from Siamsil's existing display API, never generated. */
export const NEW_YEAR = 2027;
/** "Happy New Year", in the project owner's own words (given 2027-01-01). */
export const ZOMI_GREETING = "Kum Thak Nuam";
/** The New Year wish on the opening screen. The Zomi is the project owner's, word for word (given 2027-01-01). */
export const ZOMI_WISH = "Kum thak in note tungah lungmuanna, cidamna, lungdamna, leh kipatna thak a hoih mahmah hong tungsak ta hen.";
export const ENGLISH_WISH = "May the new year bring you peace, good health, happiness and beautiful new beginnings.";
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
export const VERSE_LANGUAGES = ["zomi", "english", "burmese"] as const;
export type VerseLanguage = (typeof VERSE_LANGUAGES)[number];
export const LANGUAGE_LABELS: Record<VerseLanguage, string> = { zomi: "Zomi", english: "English", burmese: "Burmese" };
export type Version = { id: string; language_iso?: string | null; rights_source?: string | null; name: string; abbreviation: string; copyright?: string | null };
export type VerseRow = { verse: number; label: string; text: string };
/** Old single-language share links can still pin that edition on the new multilingual card. */
export type Selection = { reference: VerseRef; language?: VerseLanguage; versionId?: string };

export function parseSelection(language: unknown, ref: unknown, version: unknown): Selection | null {
  const reference = REFERENCES.find(item => item.id === ref);
  if (!reference) return null;
  if (typeof language !== "string" || !VERSE_LANGUAGES.includes(language as VerseLanguage)) return { reference };
  const versionId = typeof version === "string" && /^[a-z0-9_-]{1,32}$/.test(version) ? version : undefined;
  return { reference, language: language as VerseLanguage, versionId };
}

export function pickReference(previous?: string, random = Math.random): VerseRef {
  const pool = REFERENCES.filter(item => item.id !== previous);
  const index = Math.min(pool.length - 1, Math.max(0, Math.floor(random() * pool.length)));
  return pool[index] ?? pool[0];
}

export function chooseVersion<V extends Version>(versions: readonly V[], language: VerseLanguage, requested?: string): V | undefined {
  const eligible = versions.filter(item => {
    if (language === "zomi") return item.language_iso === "ctd";
    if (language === "english") return item.id === "web" && item.language_iso === "eng";
    return item.id === "bjb" && ["mya", "bur", "my"].includes(item.language_iso ?? "");
  });
  if (requested) return eligible.find(item => item.id === requested);
  const preferred = { zomi: "tdb", english: "web", burmese: "bjb" }[language];
  return eligible.find(item => item.id === preferred) ?? eligible[0];
}

export function chooseCardVersions<V extends Version>(versions: readonly V[], selection: Selection) {
  return VERSE_LANGUAGES.map(language => ({
    language,
    version: chooseVersion(versions, language, selection.language === language ? selection.versionId : undefined),
  }));
}

/**
 * The verse without the { } that the TDB text prints around Topa (the English LORD): "{ Topa, } ka" reads "Topa, ka".
 * The project owner asked for this on the New Year card only (2027-01-01). Every word and mark stays as published, and the
 * Bible reader and the stored text are unchanged.
 */
export function withoutBrackets(text: string): string {
  return text.replace(/\{\s*([^{}]*?)\s*\}/g, "$1");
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

export function versePath(selection: Selection) {
  const params = new URLSearchParams({ ref: selection.reference.id });
  if (selection.language && selection.versionId) {
    params.set("lang", selection.language);
    params.set("v", selection.versionId);
  }
  return "/bible/new-year?" + params.toString();
}

/** "Philippians 4:13". Pictures leave the site, so they name the verse this way and not with a Bible edition's own book names,
 * which are cleared for display only. */
export function plainReference(reference: VerseRef) {
  const [book, chapter, verse] = reference.id.split("-");
  return book[0].toUpperCase() + book.slice(1) + " " + chapter + ":" + verse;
}

/** Raise this when the link pictures change. Facebook keeps what it once read for an address, so the address changes too. */
export const PICTURE_VERSION = 3;
export function sharedPath(selection: Selection) {
  return versePath(selection) + "&p=" + PICTURE_VERSION;
}

/** One short credit line. A © line that is not "© owner, year" keeps its publisher's full wording. */
export function shortCredit(version: { abbreviation: string; name: string; copyright?: string | null }): string {
  const copyright = version.copyright ?? "";
  const owner = /©\s*[^\s\d©][^©]*?\b\d{4}\b/.exec(copyright)?.[0];
  if (owner) return version.abbreviation + " " + owner;
  if (copyright.includes("©")) return version.abbreviation + " " + copyright;
  return version.name + (/public domain/i.test(copyright) ? " · public domain" : "");
}

/** Only the documented public-domain WEB source is approved for full-text graphic export.
 * Other display-cleared Bibles get a reference/link card; missing or unknown rights fail closed. */
export function canExportText(version: Version): boolean {
  return version.id === "web" && version.language_iso === "eng" && version.rights_source === "bible_web";
}
