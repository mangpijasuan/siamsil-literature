"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ApiError, getBibleVersions, searchBibleVersion, searchDictionary, type BibleVersionInfo, type DictionaryEntry } from "@/lib/api";
import { BIBLE_MIN_QUERY, bibleSearchHref, dictionaryHref, matchPages, moveActive, opensCommandBar, translateHref, type PageResult } from "@/lib/commandSearch";
import { IconSearch } from "@/components/Icons";
import { bibleHref } from "@/lib/bible/references";

/** Opens the command bar from anywhere (for example a button elsewhere on the page). */
export const OPEN_SEARCH_EVENT = "siamsil:open-search";

type Row = { id: string; href: string; plain?: boolean; section: string; title: ReactNode; detail?: ReactNode; badge?: string; lang?: string };
type Verse = { href: string; reference: string; text: string; lang?: string };
type Song = { id: string; title: string; number?: string | number | null };
/** A finished search: the query it answered, its rows, and whether it failed (or, for the Bible, had nothing to search). */
type Remote<T> = { query: string; items: T[]; failed?: boolean; off?: boolean };

const DEBOUNCE_MS = 180;

// Fetched once per visit and shared by every opening of the bar.
let versionsPromise: Promise<BibleVersionInfo[] | null> | null = null;
let songsPromise: Promise<Song[]> | null = null;

function loadVersions(): Promise<BibleVersionInfo[] | null> {
  versionsPromise ??= getBibleVersions().then((data) => data.versions, (error: unknown) => {
    versionsPromise = null; // try again next time
    return error instanceof ApiError && error.status === 503 ? [] : null;
  });
  return versionsPromise;
}

function loadSongs(): Promise<Song[]> {
  songsPromise ??= fetch("/api/songs", { cache: "no-store" })
    .then((response) => (response.ok ? response.json() : { songs: [] }))
    .then((data: { songs?: unknown }) => (Array.isArray(data.songs) ? data.songs.filter((song): song is Song => !!song && typeof song.id === "string" && typeof song.title === "string") : []))
    .catch(() => { songsPromise = null; return []; });
  return songsPromise;
}

/** The version to search: the one being read on a Bible page, else the first Zomi version, else the first one. */
function chooseVersion(versions: BibleVersionInfo[], search: string): BibleVersionInfo | null {
  const wanted = new URLSearchParams(search).get("v");
  return versions.find((v) => v.id === wanted) ?? versions.find((v) => v.language_iso === "ctd") ?? versions[0] ?? null;
}

function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  const at = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (at < 0) return <>{text}</>;
  return <>{text.slice(0, at)}<mark>{text.slice(at, at + q.length)}</mark>{text.slice(at + q.length)}</>;
}

/** A verse excerpt centred on the match, so the matched words are visible in one line. */
function excerpt(text: string, query: string, room = 110): string {
  if (text.length <= room) return text;
  const at = Math.max(0, text.toLowerCase().indexOf(query.trim().toLowerCase()));
  const start = Math.max(0, Math.min(at - 30, text.length - room));
  return `${start > 0 ? "…" : ""}${text.slice(start, start + room).trim()}${start + room < text.length ? "…" : ""}`;
}

/**
 * Site-wide search: press / or ⌘K (Ctrl+K), or use the header button. One box finds pages, dictionary words, Bible verses
 * and songs as you type, grouped by kind; arrow keys move, Enter opens, Esc closes. Dictionary rows keep their review status.
 */
export default function CommandBar() {
  const router = useRouter();
  const pathname = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [settled, setSettled] = useState("");
  const [active, setActive] = useState(-1);
  const [words, setWords] = useState<Remote<DictionaryEntry>>({ query: "", items: [] });
  const [verses, setVerses] = useState<Remote<Verse>>({ query: "", items: [] });
  const [songs, setSongs] = useState<Song[]>([]);
  const onBible = pathname.startsWith("/bible");

  const show = useCallback(() => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setOpen(true);
  }, []);

  const hide = useCallback(() => {
    setOpen(false);
    setQuery(""); setSettled(""); setActive(-1);
  }, []);

  // Keyboard shortcuts and the open event.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (opensCommandBar(event, event.target as HTMLElement | null)) { event.preventDefault(); show(); }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_SEARCH_EVENT, show);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener(OPEN_SEARCH_EVENT, show); };
  }, [show]);

  // The native dialog gives a modal (the page behind is inert) and Esc; focus returns to where it was.
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) { element.showModal(); input.current?.focus(); void loadSongs().then(setSongs); }
    if (!open && element.open) { element.close(); opener.current?.focus(); }
  }, [open]);

  // Wait for typing to pause before searching the server.
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(query.trim()), DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [query]);

  // Dictionary: English and Zomi headwords, merged.
  useEffect(() => {
    if (!open || settled.length < 2) return;
    let live = true;
    Promise.allSettled([searchDictionary(settled, { direction: "en-ctd", limit: 4 }), searchDictionary(settled, { direction: "ctd-en", limit: 4 })])
      .then((results) => {
        if (!live) return;
        const found = results.flatMap((result) => (result.status === "fulfilled" ? result.value.results : []));
        const unique = found.filter((entry, index) => found.findIndex((other) => other.id === entry.id) === index).slice(0, 5);
        const failed = results.every((result) => result.status === "rejected");
        setWords({ query: settled, items: unique, failed });
      });
    return () => { live = false; };
  }, [open, settled]);

  // Bible: verses in the version being read, or the first Zomi version.
  useEffect(() => {
    if (!open || settled.length < BIBLE_MIN_QUERY) return;
    let live = true;
    void loadVersions().then(async (versions) => {
      if (!live) return;
      if (versions === null) { setVerses({ query: settled, items: [], failed: true }); return; }
      const version = chooseVersion(versions, window.location.search);
      if (!version) { setVerses({ query: settled, items: [], off: true }); return; }
      try {
        const data = await searchBibleVersion(version.id, { q: settled, limit: 4 });
        if (!live) return;
        setVerses({ query: settled, items: data.results.map((hit) => ({
          href: bibleHref({ v: version.id, book: hit.book_id, chapter: hit.chapter }, hit.verse),
          reference: `${hit.name_local || hit.name} ${hit.chapter}:${hit.verse}`,
          text: hit.text,
          lang: version.language_iso === "ctd" ? "ctd" : undefined,
        })) });
      } catch {
        if (live) setVerses({ query: settled, items: [], failed: true });
      }
    });
    return () => { live = false; };
  }, [open, settled]);

  // What to show is worked out from the query: while a new search runs, the previous rows stay (no flicker).
  const wantWords = open && settled.length >= 2;
  const wantVerses = open && settled.length >= BIBLE_MIN_QUERY;
  const wordItems = useMemo(() => (wantWords ? words.items : []), [wantWords, words.items]);
  const verseItems = useMemo(() => (wantVerses ? verses.items : []), [wantVerses, verses.items]);
  const wordsLoading = wantWords && words.query !== settled;
  const versesLoading = wantVerses && verses.query !== settled;

  const pages = useMemo(() => matchPages(query, query.trim() ? 4 : 8), [query]);
  const songRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return songs.filter((song) => song.title.toLowerCase().includes(q) || String(song.number ?? "") === q).slice(0, 4);
  }, [songs, query]);

  const rows: Row[] = useMemo(() => {
    const q = query.trim();
    const pageRows: Row[] = pages.map((page: PageResult) => ({ id: `p-${page.href}`, href: page.href, plain: page.plain, section: q ? "Pages" : "Go to", title: <Highlight text={page.label} query={q} />, detail: page.hint }));
    const wordRows: Row[] = wordItems.map((entry) => ({
      id: `w-${entry.id}`, href: dictionaryHref(entry.english, "en-ctd"), section: "Dictionary",
      title: <><Highlight text={entry.english} query={q} />{entry.zomi ? <span className="cmdk-arrow" aria-hidden="true"> → </span> : null}{entry.zomi ? <span lang="ctd"><Highlight text={entry.zomi} query={q} /></span> : null}</>,
      detail: entry.part_of_speech_full ?? entry.part_of_speech ?? undefined,
      badge: entry.verified && !entry.flagged ? "Verified" : "Unreviewed",
    }));
    const verseRows: Row[] = verseItems.map((verse, index) => ({ id: `v-${index}`, href: verse.href, section: "Bible", title: verse.reference, detail: <Highlight text={excerpt(verse.text, q)} query={q} />, lang: verse.lang }));
    const songList: Row[] = songRows.map((song) => ({ id: `s-${song.id}`, href: `/songs?song=${encodeURIComponent(song.id)}`, section: "Songs & Hymns", title: <Highlight text={`${song.number ? `${song.number}. ` : ""}${song.title}`} query={q} /> }));
    const actions: Row[] = q.length >= 2 ? [
      { id: "a-dict", href: dictionaryHref(q), section: "Search everywhere", title: <>Search the Dictionary for “{q}”</> },
      ...(q.length >= BIBLE_MIN_QUERY ? [{ id: "a-bible", href: bibleSearchHref(q, onBible ? window.location.search : ""), section: "Search everywhere", title: <>Search the Bible for “{q}”</> }] : []),
      { id: "a-translate", href: translateHref(q), section: "Search everywhere", title: <>Translate “{q}”</> },
    ] : [];
    const groups = onBible ? [verseRows, wordRows, songList, pageRows] : [wordRows, verseRows, songList, pageRows];
    return [...(q ? [] : pageRows), ...(q ? groups.flat() : []), ...actions];
  }, [pages, wordItems, verseItems, songRows, query, onBible]);

  // The highlight never points past the last row.
  const current = Math.min(active, rows.length - 1);

  const go = (row: Row) => {
    hide();
    if (row.plain) window.location.assign(row.href);
    else router.push(row.href);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = moveActive(current, rows.length, event.key === "ArrowDown" ? 1 : -1);
      setActive(next);
      document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter") {
      const row = rows[current] ?? rows.find((candidate) => candidate.id === "a-dict");
      if (row) { event.preventDefault(); go(row); }
    }
  };

  const searching = wordsLoading || versesLoading || settled !== query.trim();
  const trouble = [wantWords && !wordsLoading && words.failed ? "the Dictionary" : null, wantVerses && !versesLoading && verses.failed ? "the Bible" : null].filter(Boolean);
  const q = query.trim();
  // "No matches" only when every search actually answered; a failed search says so instead.
  const noResults = q.length >= 2 && !searching && trouble.length === 0 && rows.every((row) => row.section === "Search everywhere");

  let lastSection = "";
  return (
    <>
      <button type="button" className="cmdk-trigger" onClick={show} aria-haspopup="dialog" aria-keyshortcuts="/ Control+K Meta+K" aria-label="Search Siamsil">
        <IconSearch size={17} />
        <span className="cmdk-trigger-label" aria-hidden="true">Search</span>
        <kbd className="cmdk-trigger-key" aria-hidden="true">/</kbd>
      </button>
      <dialog ref={dialog} className="cmdk" aria-label="Search Siamsil" onClose={() => { if (open) hide(); }} onClick={(event) => { if (event.target === event.currentTarget) hide(); }}>
        <div className="cmdk-panel" onKeyDown={onKeyDown}>
          <div className="cmdk-field">
            <IconSearch size={19} />
            <input
              ref={input}
              type="text"
              role="combobox"
              aria-label="Search words, verses, songs and pages"
              aria-expanded={open && rows.length > 0}
              aria-controls={listId}
              aria-activedescendant={current >= 0 ? `${listId}-${current}` : undefined}
              aria-autocomplete="list"
              aria-describedby={`${listId}-hint`}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              enterKeyHint="search"
              placeholder="Search Siamsil"
              value={query}
              maxLength={100}
              onChange={(event) => { setQuery(event.target.value); setActive(event.target.value.trim() ? 0 : -1); }}
            />
            {searching && q.length >= 2 ? <span className="cmdk-spinner" aria-hidden="true" /> : null}
            <button type="button" className="cmdk-close" onClick={hide} aria-label="Close search"><span className="cmdk-close-key" aria-hidden="true">Esc</span><span className="cmdk-close-word" aria-hidden="true">Cancel</span></button>
          </div>
          <p id={`${listId}-hint`} className="sr-only">Use the up and down arrow keys to choose a result and Enter to open it.</p>
          <div className="cmdk-results">
            <ul id={listId} role="listbox" aria-label="Results">
              {rows.map((row, index) => {
                const heading = row.section !== lastSection ? row.section : null;
                lastSection = row.section;
                return (
                  <li key={row.id} role="presentation">
                    {heading ? <p className="cmdk-section" aria-hidden="true">{heading}</p> : null}
                    <div
                      id={`${listId}-${index}`}
                      role="option"
                      aria-selected={index === current}
                      className={`cmdk-row${index === current ? " is-active" : ""}${row.section === "Search everywhere" ? " cmdk-action" : ""}`}
                      onMouseMove={() => { if (index !== current) setActive(index); }}
                      onClick={() => go(row)}
                    >
                      <span className="cmdk-row-main">
                        <span className="cmdk-row-title">{row.title}</span>
                        {row.detail ? <span className="cmdk-row-detail" lang={row.lang}>{row.detail}</span> : null}
                      </span>
                      {row.badge ? <span className={`cmdk-badge${row.badge === "Verified" ? " is-verified" : ""}`}>{row.badge}</span> : null}
                      {row.section === "Search everywhere" ? <span className="cmdk-go" aria-hidden="true">↵</span> : null}
                    </div>
                  </li>
                );
              })}
            </ul>
            {noResults ? <p className="cmdk-note" role="status">No words, verses, songs or pages match “{q}”. Try the full search below or check the spelling.</p> : null}
            {trouble.length > 0 && !searching ? <p className="cmdk-note" role="status">Couldn&apos;t search {trouble.join(" or ")} right now. The links below still open the full search.</p> : null}
            {!q ? <p className="cmdk-note">Type a word in English or Zomi, a Bible word, a song title or a page name.</p> : null}
          </div>
          <div className="cmdk-footer" aria-hidden="true"><span><kbd>↑</kbd><kbd>↓</kbd> choose</span><span><kbd>↵</kbd> open</span><span><kbd>Esc</kbd> close</span></div>
        </div>
      </dialog>
    </>
  );
}
