// The command bar's pure parts: which pages it knows, how they rank, when a key opens it, and where results lead.
// No React and no network here, so it can be unit tested.

import { PRODUCT_LINKS, RESOURCE_LINKS, SITE_LINKS } from "./literature.ts";

export type PageResult = { label: string; href: string; hint: string; plain?: boolean; keywords?: string };

const HINTS: Record<string, { hint: string; keywords?: string }> = {
  "/zomidictionary": { hint: "English and Zomi words", keywords: "word meaning lookup thuguk" },
  "/zomitranslate": { hint: "Stored English–Zomi translations", keywords: "translation sentence phrase" },
  "/chat": { hint: "Ask Siamsil Intelligence", keywords: "si ai assistant question" },
  "/bible": { hint: "Read the Zomi Bible", keywords: "laisiangtho scripture verse chapter" },
  "/songs": { hint: "Zomi worship songs", keywords: "hymn hymns la phatna lyrics" },
  "/church-manager/index.html": { hint: "Members, giving and attendance", keywords: "church members giving" },
  "/library": { hint: "Books and collections", keywords: "books archive collection" },
  "/learning": { hint: "Phrases and citizenship practice", keywords: "learn lesson course citizenship" },
  "/bookstore": { hint: "Books for sale (in development)", keywords: "buy shop" },
  "/publisher": { hint: "Publish your writing (in development)", keywords: "author publish" },
  "/resources": { hint: "Where Siamsil's data comes from", keywords: "sources data provenance" },
  "/zomi-language": { hint: "About the Zomi language", keywords: "zomi language tedim" },
  "/#services": { hint: "Websites and software", keywords: "build website app" },
  "/pricing": { hint: "Free and planned plans", keywords: "price plan subscription" },
  "/invite": { hint: "Share Siamsil by text, email or QR code", keywords: "share friend qr code link" },
  "/help": { hint: "Answers to common questions", keywords: "faq support" },
};

/** Every page the command bar can open, in menu order. */
export const PAGE_INDEX: readonly PageResult[] = [
  ...PRODUCT_LINKS.map((link) => ({ ...link, ...(HINTS[link.href] ?? { hint: "" }) })),
  ...SITE_LINKS.map((link) => ({ ...link, ...(HINTS[link.href] ?? { hint: "" }) })),
  ...RESOURCE_LINKS.map((link) => ({ ...link, ...(HINTS[link.href] ?? { hint: "" }) })),
  { label: "My Workspace", href: "/workspace", hint: "Saved words, translations and progress", keywords: "saved bookmarks history" },
  { label: "About Siamsil", href: "/about", hint: "What Siamsil is" },
  { label: "Home", href: "/literature", hint: "Siamsil Literature home page" },
  { label: "Siamsil Technologies", href: "/", hint: "The company and its products" },
];

const normalize = (text: string) => text.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").trim();

/** Pages for a query: title starts with it, then a word in the title does, then the hint or keywords contain it. */
export function matchPages(query: string, limit = 5): PageResult[] {
  const q = normalize(query);
  if (!q) return PAGE_INDEX.slice(0, limit);
  const scored = PAGE_INDEX.map((page, order) => {
    const label = normalize(page.label);
    const rest = normalize(`${page.hint} ${page.keywords ?? ""}`);
    const score = label.startsWith(q) ? 0
      : label.split(/[^a-z0-9]+/).some((word) => word.startsWith(q)) ? 1
      : label.includes(q) ? 2
      : rest.split(/[^a-z0-9]+/).some((word) => word.startsWith(q)) ? 3
      : -1;
    return { page, score, order };
  }).filter(({ score }) => score >= 0);
  scored.sort((a, b) => a.score - b.score || a.order - b.order);
  return scored.slice(0, limit).map(({ page }) => page);
}

type KeyLike = { key: string; metaKey?: boolean; ctrlKey?: boolean; altKey?: boolean; defaultPrevented?: boolean };
type TargetLike = { tagName?: string; isContentEditable?: boolean; type?: string } | null;

/** Whether an element takes typed text (so a keyboard is open on a phone, and "/" is a character, not a shortcut). */
export function isTextEntry(target: TargetLike): boolean {
  const tag = target?.tagName?.toUpperCase();
  return Boolean(target?.isContentEditable) || tag === "TEXTAREA" || tag === "SELECT"
    || (tag === "INPUT" && !["checkbox", "radio", "button", "submit", "reset", "range", "color", "file"].includes((target?.type ?? "text").toLowerCase()));
}

/** ⌘K / Ctrl+K open the bar from anywhere; "/" opens it unless the person is typing in a field. */
export function opensCommandBar(event: KeyLike, target: TargetLike): boolean {
  if (event.defaultPrevented || event.altKey) return false;
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") return true;
  if (event.key !== "/" || event.metaKey || event.ctrlKey) return false;
  return !isTextEntry(target);
}

/** Dictionary results page for a word (English or Zomi: the page picks the direction). */
export function dictionaryHref(query: string, direction?: "en-ctd" | "ctd-en"): string {
  const params = new URLSearchParams({ q: query.trim() });
  if (direction) params.set("dir", direction);
  return `/zomidictionary?${params.toString()}`;
}

export function translateHref(query: string): string {
  return `/zomitranslate?${new URLSearchParams({ q: query.trim() }).toString()}`;
}

/** Bible search, keeping the version (and comparison) the person is reading when they are on a Bible page. */
export function bibleSearchHref(query: string, currentSearch = ""): string {
  const current = new URLSearchParams(currentSearch);
  const next = new URLSearchParams({ q: query.trim() });
  for (const key of ["v", "compare"]) { const value = current.get(key); if (value) next.set(key, value); }
  return `/bible/search?${next.toString()}`;
}

/** Moves the highlighted row, wrapping at both ends; -1 means nothing highlighted. */
export function moveActive(current: number, count: number, step: 1 | -1): number {
  if (count <= 0) return -1;
  if (current < 0) return step === 1 ? 0 : count - 1;
  return (current + step + count) % count;
}

/** Bible search needs at least this many characters (shorter queries match too many verses to be useful). */
export const BIBLE_MIN_QUERY = 3;
