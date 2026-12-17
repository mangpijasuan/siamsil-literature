// Groups and names the pages the service worker saved for offline reading (the Offline page lists them).

export type SavedPage = { href: string; title: string };
export type SavedGroup = { key: string; title: string; pages: { href: string; label: string }[] };

const SUFFIX = /\s*[|·–-]\s*Siamsil\b.*$/i;

function decode(text: string): string {
  return text.replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}

/** A readable name: the page title without " | Siamsil", or for a search, what was searched. */
export function savedLabel(page: SavedPage): string {
  const url = new URL(page.href, "https://siamsil.invalid");
  const query = url.searchParams.get("q");
  if (query && url.pathname === "/zomidictionary") return `“${query}” in the Dictionary`;
  if (query && url.pathname === "/zomitranslate") return `“${query}” in Translate`;
  if (query && url.pathname === "/bible/search") return `“${query}” in the Bible`;
  const title = decode(page.title).replace(SUFFIX, "").trim();
  return title || url.pathname;
}

const GROUPS: { key: string; title: string; test: (path: string) => boolean }[] = [
  { key: "bible", title: "Bible", test: (path) => path === "/bible" || path.startsWith("/bible/") },
  { key: "words", title: "Dictionary and Translate", test: (path) => path === "/zomidictionary" || path.startsWith("/zomidictionary/") || path === "/zomitranslate" || path.startsWith("/zomitranslate/") },
  { key: "other", title: "Other pages", test: () => true },
];

/** Saved pages in groups (Bible first), without the Offline page itself, newest first within a group. */
export function groupSavedPages(pages: SavedPage[]): SavedGroup[] {
  const seen = new Set<string>();
  const usable = pages.slice().reverse().filter((page) => {
    const path = new URL(page.href, "https://siamsil.invalid").pathname;
    if (path === "/offline" || seen.has(page.href)) return false;
    seen.add(page.href);
    return true;
  });
  const groups: SavedGroup[] = [];
  const placed = new Set<string>();
  for (const group of GROUPS) {
    const items = usable.filter((page) => !placed.has(page.href) && group.test(new URL(page.href, "https://siamsil.invalid").pathname));
    items.forEach((page) => placed.add(page.href));
    if (items.length) groups.push({ key: group.key, title: group.title, pages: items.map((page) => ({ href: page.href, label: savedLabel(page) })) });
  }
  return groups;
}
