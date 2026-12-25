"use client";
import { Fragment, useState, useEffect, useRef, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { DictionaryEntry, TranslateMatch } from "@/lib/api";
import { getDictionaryEntry, searchDictionary, suggestDictionaryWords, suggestZomiWords } from "@/lib/api";
import { pushHistory, useRecentSearches, useSavedWords } from "@/lib/localData";
import { IconSwap } from "@/components/Icons";
import { useWordCompletions } from "@/lib/useWordCompletions";
import SpellingSuggestions from "@/components/SpellingSuggestions";
import StatusNotice from "@/components/StatusNotice";
import type { Problem } from "@/lib/problems";
import { groupByPartOfSpeech } from "@/lib/translate";
import { completeTrailingWord, completionPrefix, usefulCompletions } from "@/lib/wordComplete";
import styles from "./DictionaryShell.module.css";

const EXAMPLE_WORDS = ["water", "house", "mother", "eat", "love"];
// Completion follows the search direction: English headwords, or Zomi words as Zomi writers use them.
const completeEnglish = (prefix: string) =>
  suggestDictionaryWords(prefix).then((data) => data.results.map((item) => item.source_word));
const completeZomi = (prefix: string) => suggestZomiWords(prefix).then((data) => data.words.map((item) => item.word));
const REFERENCE_NOTES = [
  { title: "Headword & meaning", text: "English and Zomi, with part of speech when available." },
  { title: "Source & review status", text: "Verified and unreviewed entries are distinguished." },
  { title: "Save for later", text: "Keep words on this device in Workspace." },
];
const LETTERS = ["A","B","C","D","E","F","G","H","I","J","K","L","M","N","O","P","Q","R","S","T","U","V","W","X","Y","Z"];

function IconSearch() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
    </svg>
  );
}
function IconBookmark({ filled }: { filled?: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>
    </svg>
  );
}
function IconVerified() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>
    </svg>
  );
}
function IconBack() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>
    </svg>
  );
}
function IconCopy() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
    </svg>
  );
}
function IconClock() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/>
    </svg>
  );
}
function IconClose() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
      <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
    </svg>
  );
}

type Props = {
  entries: DictionaryEntry[];
  query: string;
  activeLetter: string;
  direction: "en-ctd" | "ctd-en";
  letters: Array<{ letter: string; count: number }>;
  error: Problem | null;
  /** Shown on the empty page only. */
  wordOfDay?: DictionaryEntry | null;
};

export default function DictionaryShell({ entries, query, activeLetter, direction, letters, error, wordOfDay = null }: Props) {
  const [selected, setSelected] = useState<DictionaryEntry | null>(entries[0] ?? null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [exampleState, setExampleState] = useState<{ entryId: number; items: TranslateMatch[] } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const mobileAlphabetRef = useRef<HTMLElement>(null);
  const { isSaved, toggle } = useSavedWords();
  const recent = useRecentSearches("dictionary");
  const letterSet = new Set(letters.map((item) => item.letter));
  const hasLetter = (letter: string) => letter === "All" || letters.length === 0 || letterSet.has(letter);
  const selectedId = selected?.id;
  const examples = exampleState && exampleState.entryId === selectedId ? exampleState.items : [];
  const router = useRouter();
  const [searching, startSearch] = useTransition();
  const [typed, setTyped] = useState(query);
  const [focused, setFocused] = useState(false);
  const [liveResults, setLiveResults] = useState<{ query: string; direction: string; entries: DictionaryEntry[] } | null>(null);
  const [active, setActive] = useState(-1);
  const [copied, setCopied] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  const backButton = useRef<HTMLButtonElement>(null);
  const lastRow = useRef<HTMLElement | null>(null);
  const pushedEntry = useRef(false);
  const [fade, setFade] = useState({ left: false, right: false });
  const typedPrefix = completionPrefix(typed);
  const completions = usefulCompletions(
    useWordCompletions(typedPrefix, direction === "ctd-en" ? completeZomi : completeEnglish),
    typedPrefix ?? "",
  );
  // Search in place while keeping the input focused.
  const liveQuery = typed.trim();
  useEffect(() => {
    if (liveQuery.length < 2 || !focused) return;
    let current = true;
    const timer = setTimeout(() => {
      searchDictionary(liveQuery, { direction, limit: 6 })
        .then(data => { if (current) setLiveResults({ query: liveQuery, direction, entries: data.results }); })
        .catch(() => { if (current) setLiveResults({ query: liveQuery, direction, entries: [] }); });
    }, 350);
    return () => { current = false; clearTimeout(timer); };
  }, [liveQuery, direction, focused]);
  const matches = liveResults?.query === liveQuery && liveResults.direction === direction ? liveResults.entries : [];
  const options: Array<{ value: string; recent: boolean; meaning?: string }> = liveQuery
    ? matches.length > 0
      ? matches.map(entry => ({ value: direction === "ctd-en" ? entry.zomi || liveQuery : entry.english, meaning: direction === "ctd-en" ? entry.english : entry.zomi || undefined, recent: false }))
      : completions.map(word => ({ value: completeTrailingWord(typed, word).trimEnd(), recent: false }))
    : recent.slice(0, 5).map(word => ({ value: word, recent: true }));
  const listOpen = focused && options.length > 0;

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    getDictionaryEntry(selectedId)
      .then((entry) => {
        if (!cancelled) {
          setSelected((current) => (current && current.id === entry.id ? { ...current, ...entry } : current));
          setExampleState({ entryId: entry.id, items: entry.examples ?? [] });
        }
      })
      .catch(() => {
        if (!cancelled) setExampleState({ entryId: selectedId, items: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  useEffect(() => {
    if (query) pushHistory("dictionary", query);
  }, [query]);

  useEffect(() => {
    const strip = mobileAlphabetRef.current;
    const current = strip?.querySelector<HTMLElement>('[aria-current="true"]');
    if (strip && current && strip.clientWidth > 0) {
      const position = current.getBoundingClientRect().left - strip.getBoundingClientRect().left + strip.scrollLeft;
      if (position < strip.scrollLeft || position + current.offsetWidth > strip.scrollLeft + strip.clientWidth) {
        strip.scrollLeft = Math.max(0, position - strip.clientWidth / 2 + current.offsetWidth / 2);
      }
    }
  }, [activeLetter]);

  // Edge fades on the A–Z strip show when more letters are off-screen.
  useEffect(() => {
    const strip = mobileAlphabetRef.current;
    if (!strip) return;
    const update = () => setFade({ left: strip.scrollLeft > 4, right: strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 4 });
    update();
    strip.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => { strip.removeEventListener("scroll", update); window.removeEventListener("resize", update); };
  }, [activeLetter]);

  // The phone back gesture closes the entry page instead of leaving the Dictionary.
  useEffect(() => {
    const onPop = () => { pushedEntry.current = false; setDetailOpen(false); };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // On a phone the entry is a full page: the page behind it does not scroll, and focus goes to Back and returns to the row.
  useEffect(() => {
    if (!detailOpen || !window.matchMedia("(max-width: 959px)").matches) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    backButton.current?.focus();
    return () => {
      document.body.style.overflow = previous;
      lastRow.current?.focus();
    };
  }, [detailOpen]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") closeEntry(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const letterCount = activeLetter !== "All" ? letters.find((item) => item.letter === activeLetter)?.count : undefined;
  // What the reference card is about: the browsed letter or search, shown above the selected entry.
  const browsing = query
    ? `Results for \u201c${query}\u201d \u00b7 ${entries.length} ${entries.length === 1 ? "entry" : "entries"}`
    : activeLetter !== "All"
      ? `Letter ${activeLetter} \u00b7 ${letterCount ?? entries.length} ${(letterCount ?? entries.length) === 1 ? "entry" : "entries"}`
      : null;

  function go(href: string) {
    setFocused(false);
    startSearch(() => router.push(href));
  }

  function submitSearch(event: React.FormEvent) {
    event.preventDefault();
    const value = typed.trim();
    if (!value) return;
    go(hrefFor({ q: value, letter: "All" }));
  }

  function onSearchKey(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" && options.length) { event.preventDefault(); setActive((i) => (i + 1) % options.length); }
    else if (event.key === "ArrowUp" && options.length) { event.preventDefault(); setActive((i) => (i <= 0 ? options.length - 1 : i - 1)); }
    else if (event.key === "Escape") { setFocused(false); setActive(-1); }
    else if (event.key === "Enter" && listOpen && active >= 0) { event.preventDefault(); go(hrefFor({ q: options[active].value, letter: "All" })); }
  }

  async function copyEntry(entry: DictionaryEntry) {
    try {
      await navigator.clipboard.writeText([entry.english, entry.zomi].filter(Boolean).join(" \u2014 "));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard may be blocked */
    }
  }

  function selectEntry(entry: DictionaryEntry) {
    lastRow.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSelected(entry);
    setDetailOpen(true);
    if (!pushedEntry.current && window.matchMedia("(max-width: 959px)").matches) {
      pushedEntry.current = true;
      window.history.pushState(null, "", window.location.href);
    }
  }

  /** Close the entry page. If it added a history step, go back one so the stack stays as it was. */
  function closeEntry() {
    if (pushedEntry.current) {
      pushedEntry.current = false;
      window.history.back();
      return;
    }
    setDetailOpen(false);
  }

  function hrefFor(next: { letter?: string; dir?: string; q?: string }) {
    const params = new URLSearchParams();
    const qValue = next.q ?? query;
    const letterValue = next.letter ?? (activeLetter !== "All" ? activeLetter : "");
    const dirValue = next.dir ?? direction;
    if (qValue) params.set("q", qValue);
    if (letterValue && letterValue !== "All") params.set("letter", letterValue);
    if (dirValue === "ctd-en") params.set("dir", "ctd-en");
    const qs = params.toString();
    return qs ? `/zomidictionary?${qs}` : "/zomidictionary";
  }

  const showEmpty = !error && !query && activeLetter === "All" && entries.length === 0;
  const showNoResults = !error && (query || activeLetter !== "All") && entries.length === 0;

  return (
    <div className={`dict-root ${styles.page}${showEmpty ? ` ${styles.empty}` : ""}`} data-searching={searching ? "true" : undefined} data-query-active={query && activeLetter === "All" ? "true" : undefined}>
      {/* ── Page header ── */}
      <div className="dict-header">
        <h1 className="tool-heading">Siamsil Dictionary</h1>

        <Link
          href={hrefFor({ dir: direction === "en-ctd" ? "ctd-en" : "en-ctd" })}
          className="tr-langs dict-langs"
        >
          <span className="dict-active-language">{direction === "en-ctd" ? "English" : "Zomi"}</span>
          <span className="dict-sr-only"> to </span>
          <span className="dict-swap-icon" aria-hidden="true"><IconSwap /></span>
          <span>{direction === "en-ctd" ? "Zomi" : "English"}</span>
          <span className="dict-sr-only">. Switch to {direction === "en-ctd" ? "Zomi to English" : "English to Zomi"}</span>
        </Link>
        <p className="dict-direction-note dict-sr-only">{direction === "en-ctd" ? "English → Zomi" : "Zomi → English"} · Bidirectional lookup · <span>ISO 639-3: ctd</span></p>

        <div className="dict-search-row">
          <form action="/zomidictionary" method="GET" className="dict-search-form" role="search" aria-label="Dictionary lookup" onSubmit={submitSearch}>
            <input
              name="q"
              id="dictionary-query"
              ref={searchInput}
              type="search"
              value={typed}
              placeholder="Search a word"
              aria-label={direction === "en-ctd" ? "Search English headwords" : "Search Zomi words"}
              className="dict-search-input"
              role="combobox"
              aria-expanded={listOpen}
              aria-controls="dict-suggest"
              aria-autocomplete="list"
              aria-activedescendant={listOpen && active >= 0 ? `dict-suggest-${active}` : undefined}
              autoComplete="off"
              lang={direction === "ctd-en" ? "ctd" : "en"}
              onChange={(event) => { setTyped(event.target.value); setActive(-1); }}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onKeyDown={onSearchKey}
              enterKeyHint="search"
            />
            {direction === "ctd-en" && <input type="hidden" name="dir" value="ctd-en" />}
            {activeLetter !== "All" && <input type="hidden" name="letter" value={activeLetter} />}
            {typed && (
              <button type="button" className="dict-search-clear" aria-label="Clear search" onClick={() => { setTyped(""); setActive(-1); if (query) go(hrefFor({ q: "", letter: "All" })); searchInput.current?.focus(); }}><IconClose /></button>
            )}
            <button type="submit" className="dict-primary-submit" disabled={searching} aria-label="Search dictionary"><IconSearch /></button>
            <ul id="dict-suggest" className="dict-suggest" role="listbox" aria-label={typed.trim() ? "Suggestions" : "Recent searches"} hidden={!listOpen} onMouseDown={(event) => event.preventDefault()}>
              {options.map((option, index) => (
                <li key={`${option.recent}-${option.value}`} id={`dict-suggest-${index}`} role="option" aria-selected={index === active} className={`dict-suggest-item${index === active ? " active" : ""}`}
                  lang={direction === "ctd-en" && !option.recent ? "ctd" : undefined} onClick={() => go(hrefFor({ q: option.value, letter: "All" }))}>
                  <span className="dict-suggest-icon">{option.recent ? <IconClock /> : <IconSearch />}</span>
                  <span className="dict-suggest-text">{option.value}{option.meaning && <small className="dict-suggest-meaning">{option.meaning}</small>}</span>
                </li>
              ))}
            </ul>
          </form>
          <p className="dict-sr-only" role="status">{searching ? "Searching\u2026" : ""}</p>
        </div>
        {direction === "ctd-en" && <SpellingSuggestions value={typed} onChange={setTyped} />}
      </div>

      {/* ── Three-column body ── */}
      <div className="dict-body">

        {/* ── Word list ── */}
        <div className="dict-list-col" ref={listRef}>
          {/* All | A–Z index: one bar above the results. On a phone it scrolls sideways; from tablet width it wraps and
              stays pinned, so every letter is reachable at any window height (the old vertical rail was clipped). */}
          <nav className="alpha-strip dict-alpha-strip-mobile dict-alpha-bar" ref={mobileAlphabetRef} aria-label="English headword index" data-fade-left={fade.left ? "true" : undefined} data-fade-right={fade.right ? "true" : undefined}>
            {["All", ...LETTERS].map(l => (
              <Fragment key={l}>
                {hasLetter(l) ? (
                  <Link href={hrefFor({ letter: l })} aria-current={activeLetter === l ? "true" : undefined} className={`alpha-chip${activeLetter === l ? " active" : ""}`} title={l === "All" ? "All English headwords" : `English headwords beginning with ${l}`}>{l}</Link>
                ) : <span className="alpha-chip dict-letter-unavailable" aria-disabled="true" title={`No English headwords for ${l}`}>{l}</span>}
                {l === "All" ? <span className="alpha-divider" aria-hidden="true" /> : null}
              </Fragment>
            ))}
          </nav>

          {error && <StatusNotice problem={error} compact />}

          {showEmpty && (
            <div className="dict-empty">
              <div className="dict-empty-icon">
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="var(--gray2)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>
                </svg>
              </div>
              <p className="font-playfair" style={{ fontSize: 16, fontWeight: 700, color: "var(--ds-ink)", marginBottom: 4 }}>Search the Zomi Dictionary</p>
              <p style={{ fontSize: 13, color: "var(--gray)" }}>Type a word above or tap a letter</p>
              {wordOfDay && (
                <section className={styles.wotd} aria-label="Word of the Day">
                  <span className={styles.label}>Word of the Day</span>
                  <span className={styles.word}>{wordOfDay.english}</span>
                  {wordOfDay.zomi && <span className={styles.zomi} lang="ctd">{wordOfDay.zomi}</span>}
                  <span className={styles.meta}>
                    {wordOfDay.verified && !wordOfDay.flagged ? "Verified entry" : "Unreviewed entry"}{wordOfDay.source ? ` · ${wordOfDay.source}` : ""}
                  </span>
                  <span className={styles.actions}>
                    <Link className={styles.action} href={`/zomitranslate?q=${encodeURIComponent(wordOfDay.english)}`}>Translate</Link>
                    <Link className={styles.action} href={hrefFor({ q: wordOfDay.english, letter: "All", dir: "en-ctd" })}>Full entry</Link>
                  </span>
                </section>
              )}
              {recent.length > 0 && (
                <div className="dict-suggest-group">
                  <div className="word-section-label">Recent</div>
                  <div className="dict-suggestions">
                    {recent.map((word) => (
                      <Link key={word} href={hrefFor({ q: word, letter: "All" })} className="dict-suggestion">{word}</Link>
                    ))}
                  </div>
                </div>
              )}
              <div className="dict-suggest-group">
                <div className="word-section-label">{direction === "ctd-en" ? "Try English" : "Try"}</div>
                <div className="dict-suggestions">
                  {EXAMPLE_WORDS.map((word) => (
                    <Link key={word} href={hrefFor({ q: word, letter: "All", dir: "en-ctd" })} className="dict-suggestion">{word}</Link>
                  ))}
                </div>
              </div>
            </div>
          )}

          {showNoResults && (
            <div className="dict-empty">
              <p className="font-playfair" style={{ fontSize: 16, fontWeight: 700, color: "var(--ds-ink)" }}>No results for &ldquo;{query || activeLetter}&rdquo;</p>
              <p style={{ fontSize: 13, color: "var(--gray)" }}>
                {direction === "en-ctd" ? "Try searching from Zomi instead, or check the spelling." : "Try searching from English instead, or check the spelling."}
              </p>
              <div className="dict-suggestions">
                <Link href={hrefFor({ dir: direction === "en-ctd" ? "ctd-en" : "en-ctd" })} className="dict-suggestion">
                  {direction === "en-ctd" ? "Search Zomi → English" : "Search English → Zomi"}
                </Link>
                {query && (
                  <Link href={`/zomitranslate?q=${encodeURIComponent(query)}`} className="dict-suggestion">Try Translate</Link>
                )}
                <Link href="/zomidictionary" className="dict-suggestion">Clear search</Link>
              </div>
            </div>
          )}

          {entries.length > 0 && (
            <>
              <div className="word-section-label" role="status" style={{ padding: "14px 20px 6px" }}>
                {query ? `${entries.length} results` : `${activeLetter} — ${entries.length} entries`}
              </div>
              {groupByPartOfSpeech(entries).map((group, _index, all) => (
                <Fragment key={group.heading}>
                  {all.length > 1 && <h3 className="dict-pos-heading">{group.heading}</h3>}
                  {group.items.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      className={`word-item dict-word-btn${selected?.id === entry.id ? " featured" : ""}`}
                      onClick={() => selectEntry(entry)}
                      aria-pressed={selected?.id === entry.id}
                    >
                      <div style={{ flex: 1, minWidth: 0, textAlign: "left" }}>
                        <div className="font-playfair" style={{ fontSize: 17, fontWeight: 700, color: "var(--ds-ink)", lineHeight: 1.2 }}>{entry.english}</div>
                        {entry.zomi && <div className="dict-result-translation" lang="ctd">{entry.zomi}</div>}
                        {entry.definition && entry.definition !== entry.zomi && (
                          <div style={{ fontSize: 13.5, color: "var(--gray)", marginTop: 3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "100%" }}>
                            {entry.definition}
                          </div>
                        )}
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 3, flexShrink: 0 }}>
                        {entry.part_of_speech && (
                          <span className="badge badge-cream">{entry.part_of_speech}</span>
                        )}
                        {entry.verified && !entry.flagged && (
                          <span className="dict-list-verified" aria-label="Verified entry"><IconVerified /></span>
                        )}
                      </div>
                    </button>
                  ))}
                </Fragment>
              ))}
            </>
          )}
        </div>

        {/* ── Detail panel (desktop sticky, mobile modal) ── */}
        <>
          {/* Mobile backdrop */}
          <div
            className={`dict-detail-backdrop${detailOpen ? " visible" : ""}`}
            onClick={closeEntry}
          />
          <aside className={`dict-detail${detailOpen ? " mobile-open" : ""}`} aria-label="Dictionary entry and reference guide">
            {selected ? (
              <>
                {/* Mobile close */}
                <button
                  type="button"
                  ref={backButton}
                  className="dict-detail-close"
                  onClick={closeEntry}
                  aria-label="Back to results"
                >
                  <IconBack /><span className="dict-back-text">Results</span>
                </button>

                {browsing && <p className="dict-ref-context" aria-live="polite">{browsing}</p>}

                {/* Word + POS row */}
                <div className="dict-detail-top">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p className="dict-entry-kicker">ENGLISH HEADWORD</p>
                    <h2 className="font-playfair dict-detail-word">{selected.english}</h2>
                    {selected.pronunciation && <p className="dict-entry-pronunciation">Pronunciation: {selected.pronunciation}</p>}
                  </div>
                  <button type="button" className="dict-save-btn dict-copy-btn" onClick={() => void copyEntry(selected)} aria-label={copied ? "Copied" : "Copy word and meaning"} title={copied ? "Copied" : "Copy"}>
                    <IconCopy />
                  </button>
                  <button
                    type="button"
                    className={`dict-save-btn${isSaved(selected.id) ? " saved" : ""}`}
                    onClick={() => toggle({
                      id: selected.id,
                      english: selected.english,
                      zomi: selected.zomi ?? null,
                    })}
                    aria-label={isSaved(selected.id) ? "Unsave" : "Save word"}
                    aria-pressed={isSaved(selected.id)}
                    title={isSaved(selected.id) ? "Saved on this device" : "Save word on this device"}
                  >
                    <IconBookmark filled={isSaved(selected.id)} />
                  </button>
                </div>

                {/* Tags row */}
                <p className="dict-sr-only" role="status">{copied ? "Copied" : ""}</p>
                <div className="dict-detail-tags">
                  {(selected.part_of_speech_full || selected.part_of_speech) && (
                    <span className="badge badge-navy">{selected.part_of_speech_full || selected.part_of_speech}</span>
                  )}
                  {selected.domain && (
                    <span className="badge badge-cream">{selected.domain}</span>
                  )}
                  {selected.verified && !selected.flagged && (
                    <span className="badge dict-verified-badge">
                      <IconVerified /> Verified
                    </span>
                  )}
                  {selected.flagged && (
                    <span className="badge dict-review-badge">Needs review</span>
                  )}
                  {!selected.verified && !selected.flagged && (
                    <span className="badge badge-cream">Unreviewed</span>
                  )}
                </div>
                <div className="dict-entry-language"><span>Zomi lookup · ISO 639-3 <code>ctd</code></span>{selected.dialect && <span>Dialect: {selected.dialect}</span>}{selected.version && <span>Version: {selected.version}</span>}</div>

                {/* Definition */}
                {(selected.zomi || selected.definition) && (
                  <div className="dict-detail-section">
                    <h3 className="dict-detail-label">Meaning / definition</h3>
                    {selected.zomi && selected.definition && selected.definition !== selected.zomi ? (
                      <>
                        <p className="dict-detail-zomi" lang="ctd" style={{ marginBottom: 8 }}>{selected.zomi}</p>
                        <p className="dict-detail-def">{selected.definition}</p>
                      </>
                    ) : (
                      <p className="dict-detail-def" lang={selected.zomi && (!selected.definition || selected.definition === selected.zomi) ? "ctd" : undefined}>{selected.definition || selected.zomi}</p>
                    )}
                  </div>
                )}

                {selected.usage_notes && <section className="dict-detail-section"><h3 className="dict-detail-label">Usage notes</h3><p className="dict-detail-def">{selected.usage_notes}</p></section>}

                {selected.suggested_correction && (
                  <div className="dict-detail-section">
                    <h3 className="dict-detail-label">Suggested correction · not an adopted correction</h3>
                    <p className="dict-detail-source">{selected.suggested_correction}</p>
                  </div>
                )}

                {examples.length > 0 && (
                  <div className="dict-detail-section">
                    <h3 className="dict-detail-label">Example sentences</h3>
                    {examples.map((example, index) => (
                      <blockquote key={`${example.english}-${index}`} className="dict-detail-quote" style={{ marginBottom: 8 }}>
                        <div>{example.english}</div>
                        <div lang="ctd" style={{ marginTop: 4 }}>{example.zomi}</div>
                        <div style={{ marginTop: 6, fontSize: 12, fontStyle: "normal", color: "var(--gray)" }}>
                          {example.label ?? (example.flagged ? "Needs review" : example.verified ? "Verified example" : "Unreviewed example")} · Source: {example.source}{example.reference ? ` · ${example.reference}` : ""}
                        </div>
                      </blockquote>
                    ))}
                  </div>
                )}

                {/* Source */}
                <section className="dict-detail-section dict-source-panel">
                  <h3 className="dict-detail-label">Source & provenance</h3>
                  <dl><div><dt>Source</dt><dd>{selected.source || "Not provided"}</dd></div>{selected.source_reference && <div><dt>Reference</dt><dd>{selected.source_reference}</dd></div>}<div><dt>Review status</dt><dd>{selected.flagged ? "Needs review" : selected.verified ? "Verified" : "Unreviewed"}</dd></div></dl>
                  <Link href="/resources">About our sources →</Link>
                </section>
                <div className="dict-entry-actions"><Link href={`/zomitranslate?q=${encodeURIComponent(selected.english)}`}>Explore translation →</Link><Link href="/workspace">Saved words →</Link></div>
                <details className="dict-ref-notes">
                  <summary>Dictionary reference</summary>
                  <ul>{REFERENCE_NOTES.map((note) => <li key={note.title}><strong>{note.title}</strong><span>{note.text}</span></li>)}</ul>
                  <Link href="/resources">Learn about dictionary sources →</Link>
                </details>
              </>
            ) : (
              <div className="dict-detail-empty">
                <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="var(--gray2)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/>
                </svg>
                <div className="dict-reference-guide">
                  <p className="dict-entry-kicker">DICTIONARY REFERENCE</p>
                  {browsing && <p className="dict-ref-context" aria-live="polite">{browsing}</p>}
                  <h2>{browsing ? "Select an entry" : "Explore a full entry"}</h2>
                  <p>{browsing ? "Choose a result to read its meaning and source, and to save it." : "Select a result or browse the English headword index to read the meaning, usage and source information."}</p>
                  <ul>{REFERENCE_NOTES.map((note) => <li key={note.title}><strong>{note.title}</strong><span>{note.text}</span></li>)}</ul>
                  <Link href="/resources">Learn about dictionary sources →</Link>
                </div>
              </div>
            )}
          </aside>
        </>
      </div>
    </div>
  );
}
