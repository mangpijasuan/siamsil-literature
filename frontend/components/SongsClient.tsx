"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { IconMusic, IconSearch } from "@/components/Icons";
import Skeleton from "@/components/Skeleton";
import StatusNotice from "@/components/StatusNotice";
import { adjacentSongs, DEFAULT_PREFERENCES, lyricSections, markRecent, orderedSongs, parsePreferences, PREFERENCES_KEY, songNumber, toggleFavorite, type Preferences, type Song, type SortOrder } from "@/lib/hymnbook";
import styles from "./SongsClient.module.css";

type SongsResponse = { songs: Song[] };
type CatalogFilter = "all" | "favorites" | "recent";
type OpenOrigin = "list" | "link" | "reader";

function Lyrics({ lyrics, fontSize }: { lyrics: string; fontSize: number }) {
  const sections = useMemo(() => lyricSections(lyrics), [lyrics]);
  return (
    <div className={styles.lyrics} style={{ fontSize }} lang="ctd">
      {sections.map((section, index) => section.kind === "verse" ? (
        <div key={index} className={styles.verse}>
          <span className={styles.verseNumber}>{section.marker}</span>
          <div className={styles.sectionText}>{section.text}</div>
        </div>
      ) : section.kind === "chorus" ? (
        <div key={index} className={styles.chorus}>
          <div className={styles.chorusLabel}><span lang="en">Chorus</span><span className={styles.sourceMarker}>{section.marker}</span></div>
          <div className={styles.sectionText}>{section.text}</div>
        </div>
      ) : (
        <div key={index} className={styles.sectionText}>{section.text}</div>
      ))}
    </div>
  );
}

export default function SongsClient() {
  const [songs, setSongs] = useState<Song[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<CatalogFilter>("all");
  const [order, setOrder] = useState<SortOrder>("number");
  const [active, setActive] = useState<Song | null>(null);
  const [songError, setSongError] = useState("");
  const [opening, setOpening] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  const [preferences, setPreferences] = useState<Preferences>(DEFAULT_PREFERENCES);
  const preferencesRef = useRef(DEFAULT_PREFERENCES);
  const [worship, setWorship] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const detailRequest = useRef<AbortController | null>(null);
  const listScroll = useRef(0);
  const lastOpened = useRef<string | null>(null);
  const returning = useRef(false);
  const readerHeading = useRef<HTMLHeadingElement>(null);
  const listHeading = useRef<HTMLHeadingElement>(null);
  const readingBody = useRef<HTMLDivElement>(null);
  const worshipDialog = useRef<HTMLDialogElement>(null);
  const worshipButton = useRef<HTMLButtonElement>(null);
  const modeReturn = useRef<{ id: string; scroll: number } | null>(null);

  const updatePreferences = useCallback((update: (current: Preferences) => Preferences) => {
    const next = update(preferencesRef.current);
    preferencesRef.current = next;
    setPreferences(next);
    // Device preferences only: never store lyric text or the full catalog.
    try { localStorage.setItem(PREFERENCES_KEY, JSON.stringify(next)); } catch { /* use in-memory preferences */ }
  }, []);

  const openSong = useCallback(async (id: string, origin: OpenOrigin = "list") => {
    if (origin !== "reader") {
      listScroll.current = origin === "list" ? window.scrollY : 0;
      lastOpened.current = origin === "list" ? id : null;
    }
    detailRequest.current?.abort();
    const controller = new AbortController();
    detailRequest.current = controller;
    setOpening(true);
    setSongError("");
    try {
      const response = await fetch("/api/songs?id=" + encodeURIComponent(id), { cache: "no-store", signal: controller.signal });
      if (!response.ok) throw new Error("Song unavailable");
      const data: unknown = await response.json();
      if (!data || typeof data !== "object" || !("song" in data) || !data.song || typeof data.song !== "object" || !("lyrics" in data.song) || typeof data.song.lyrics !== "string" || !("id" in data.song) || data.song.id !== id || !("title" in data.song) || typeof data.song.title !== "string") throw new Error("Invalid song");
      if (!controller.signal.aborted) {
        setActive(data.song as Song);
        updatePreferences(current => markRecent(current, id));
      }
    } catch {
      if (!controller.signal.aborted) setSongError("Please try opening this song again.");
    } finally {
      if (detailRequest.current === controller && !controller.signal.aborted) setOpening(false);
    }
  }, [updatePreferences]);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/songs", { signal: controller.signal, cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw new Error("Song catalog unavailable");
        return response.json() as Promise<SongsResponse>;
      })
      .then(data => {
        if (controller.signal.aborted) return;
        if (!Array.isArray(data.songs)) throw new Error("Invalid song catalog");
        const catalog = data.songs.filter(song => song && typeof song.id === "string" && typeof song.title === "string");
        let saved = preferencesRef.current;
        try { saved = parsePreferences(localStorage.getItem(PREFERENCES_KEY)); } catch { /* storage is unavailable */ }
        preferencesRef.current = saved;
        setPreferences(saved);
        setSongs(catalog);
        setStatus("ready");
        const linked = new URLSearchParams(window.location.search).get("song");
        if (linked && catalog.some(song => song.id === linked)) void openSong(linked, "link");
      })
      .catch(() => { if (!controller.signal.aborted) setStatus("unavailable"); });
    return () => {
      controller.abort();
      detailRequest.current?.abort();
    };
  }, [attempt, openSong]);

  useLayoutEffect(() => {
    if (active) {
      if (worship) {
        const dialog = worshipDialog.current;
        if (dialog && !dialog.open) dialog.showModal();
        if (readingBody.current) readingBody.current.scrollTop = 0;
        readerHeading.current?.focus({ preventScroll: true });
      } else if (modeReturn.current) {
        const previous = modeReturn.current;
        modeReturn.current = null;
        window.scrollTo({ top: previous.id === active.id ? previous.scroll : 0, behavior: "instant" });
        worshipButton.current?.focus({ preventScroll: true });
      } else {
        window.scrollTo({ top: 0, behavior: "instant" });
        readerHeading.current?.focus({ preventScroll: true });
      }
    } else if (returning.current) {
      returning.current = false;
      window.scrollTo({ top: listScroll.current, behavior: "instant" });
      const row = lastOpened.current ? document.getElementById("song-option-" + lastOpened.current) : null;
      (row ?? listHeading.current)?.focus({ preventScroll: true });
    }
  }, [active, worship]);

  const retryCatalog = () => { setStatus("loading"); setAttempt(n => n + 1); };
  const ordered = useMemo(() => orderedSongs(songs, order), [songs, order]);
  const filtered = useMemo(() => {
    let candidates = ordered;
    if (filter === "favorites") {
      const saved = new Set(preferences.favorites);
      candidates = ordered.filter(song => saved.has(song.id));
    }
    if (filter === "recent") {
      const byId = new Map(ordered.map(song => [song.id, song]));
      candidates = preferences.recent.flatMap(id => { const song = byId.get(id); return song ? [song] : []; });
    }
    const text = query.trim().toLowerCase();
    return candidates.filter(song => [song.title, song.number, song.author].some(value => String(value ?? "").toLowerCase().includes(text)));
  }, [ordered, query, preferences.favorites, preferences.recent, filter]);

  function returnToList() {
    detailRequest.current?.abort();
    setOpening(false);
    setSongError("");
    modeReturn.current = null;
    setWorship(false);
    returning.current = true;
    setActive(null);
  }

  function enterWorship() {
    if (!active) return;
    modeReturn.current = { id: active.id, scroll: window.scrollY };
    setWorship(true);
  }

  function exitWorship() {
    // Close the native dialog before unmount so background focus/inert state is released.
    worshipDialog.current?.close();
    setWorship(false);
  }

  function changeSize(delta: number) {
    updatePreferences(current => ({ ...current, fontSize: Math.min(32, Math.max(15, current.fontSize + delta)) }));
  }

  if (active) {
    const number = songNumber(active);
    const metadata = [number && "No. " + number, active.source].filter(Boolean).join(" · ");
    const { index, previous, next } = adjacentSongs(ordered, active.id);
    const favorite = preferences.favorites.includes(active.id);
    const sizeControls = (
      <div className={styles.fontControls} role="group" aria-label="Lyrics text size">
        <button type="button" onClick={() => changeSize(-2)} disabled={preferences.fontSize <= 15} aria-label="Decrease lyrics font size">A−</button>
        <span className={styles.fontValue} aria-live="polite">{preferences.fontSize}px</span>
        <button type="button" onClick={() => changeSize(2)} disabled={preferences.fontSize >= 32} aria-label="Increase lyrics font size">A+</button>
      </div>
    );
    const reader = (
      <article className={styles.reader} aria-labelledby="song-title">
        <div className={styles.readerToolbar}>
          {worship ? <button type="button" className={styles.back} onClick={exitWorship}><span aria-hidden="true">←</span> Exit worship</button> :
            <button type="button" className={styles.back} onClick={returnToList}><span aria-hidden="true">←</span> All songs</button>}
          <div className={styles.readerActions}>
            {!worship && <button ref={worshipButton} type="button" className={styles.worshipButton} onClick={enterWorship}>Worship mode</button>}
            <button type="button" className={styles.saveButton} aria-pressed={favorite} onClick={() => updatePreferences(current => toggleFavorite(current, active.id))}>Favorite</button>
          </div>
          {worship && sizeControls}
        </div>
        <div ref={readingBody} className={styles.readingBody} tabIndex={worship ? 0 : undefined} role={worship ? "region" : undefined} aria-label={worship ? "Song lyrics" : undefined}>
          <header className={styles.songHeader}>
            <div className={styles.songMetaRow}>
              {metadata && <p className={styles.songMeta}>{metadata}</p>}
              {!worship && sizeControls}
            </div>
            <h1 id="song-title" ref={readerHeading} tabIndex={-1} className={styles.songTitle} lang="ctd">{active.title}</h1>
            {active.author && <p className={styles.songAuthor}>{active.author}</p>}
            {!active.reviewed && <div className={styles.reviewNotice} role="note">
              <strong>Unreviewed preview</strong><span>Text may contain errors.</span>
            </div>}
          </header>
          <Lyrics lyrics={active.lyrics ?? ""} fontSize={preferences.fontSize} />
        </div>
        <div className={styles.readerFooter}>
          {songError && <StatusNotice tone="error" title="This song couldn't be opened" compact>{songError}</StatusNotice>}
          {opening && <p className={styles.readerLoading} role="status">Opening song…</p>}
          <nav className={styles.songNavigation} aria-label="Navigate songs" aria-busy={opening}>
            <button type="button" disabled={!previous || opening} onClick={() => { if (previous) void openSong(previous.id, "reader"); }}><span aria-hidden="true">‹</span> Previous</button>
            <span className={styles.position}>{index >= 0 ? (index + 1) + " / " + ordered.length : ""}</span>
            <button type="button" disabled={!next || opening} onClick={() => { if (next) void openSong(next.id, "reader"); }}>Next <span aria-hidden="true">›</span></button>
          </nav>
        </div>
      </article>
    );
    return (
      <div className={styles.page}>
        {worship ? <dialog ref={worshipDialog} className={styles.worshipDialog} aria-label="Worship mode" onCancel={event => { event.preventDefault(); exitWorship(); }}>{reader}</dialog> : reader}
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <header className={styles.catalogBand}>
        <div className={styles.bandInner}>
          <Link className={styles.libraryBack} href="/library"><span aria-hidden="true">←</span> Zomi Library</Link>
          <h1 ref={listHeading} tabIndex={-1} className={styles.catalogTitle}>Zomi Songs &amp; Hymns</h1>
          <p className={styles.catalogSubtitle} lang="ctd">La leh Phatna Late</p>
        </div>
      </header>
      <section className={styles.catalog} aria-label="Song catalog">
        <label htmlFor="song-search" className={styles.searchLabel}>Search songs</label>
        <div className={styles.searchField}>
          <span aria-hidden="true"><IconSearch size={20} /></span>
          <input id="song-search" type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Title, number or author" autoComplete="off" />
        </div>
        {status === "ready" && songs.length > 0 && <div className={styles.catalogControls}>
          <div role="group" aria-label="Show songs" className={styles.filters}>
            <button type="button" aria-pressed={filter === "all"} disabled={opening} onClick={() => setFilter("all")}>All</button>
            <button type="button" aria-pressed={filter === "favorites"} disabled={opening} onClick={() => setFilter("favorites")}>Favorites</button>
            <button type="button" aria-pressed={filter === "recent"} disabled={opening} onClick={() => setFilter("recent")}>Recent</button>
          </div>
          <label className={styles.sortControl}>Sort by
            <select value={order} disabled={filter === "recent" || opening} onChange={e => setOrder(e.target.value === "title" ? "title" : "number")}>
              <option value="number">Number</option>
              <option value="title">Title A–Z</option>
            </select>
          </label>
        </div>}
        {status === "loading" && <Skeleton label="Loading the song catalog" title={false} lines={0} cards={4} className="songs-skeleton" />}
        {status === "unavailable" && <StatusNotice tone="unavailable" title="The song catalog isn't connected yet" onRetry={retryCatalog}>Songs appear here once the authorized songbook is connected. You can try again now or come back later.</StatusNotice>}
        {status === "ready" && songs.length > 0 && <p className={styles.count} role="status">{query.trim() || filter !== "all" ? filtered.length + " of " + songs.length + " songs" : songs.length + (songs.length === 1 ? " song" : " songs")}</p>}
        {status === "ready" && songs.length === 0 && <StatusNotice tone="empty" title="No songs yet">Song lyrics are awaiting import from the authorized songbook.</StatusNotice>}
        {status === "ready" && songs.length > 0 && filtered.length === 0 && (query.trim() ?
          <StatusNotice tone="empty" title="No matching songs" actions={<button type="button" onClick={() => setQuery("")}>Clear search</button>}>Try a different title, number or author.</StatusNotice> :
          filter === "favorites" ? <StatusNotice tone="empty" title="No favorites yet">Save a song to find it here on this device.</StatusNotice> :
          <StatusNotice tone="empty" title="No recent songs">Songs you open will appear here on this device.</StatusNotice>)}
        {songError && <StatusNotice tone="error" title="This song couldn't be opened" compact>{songError}</StatusNotice>}
        {opening && <p className={styles.count} role="status">Opening song…</p>}
        {filtered.length > 0 && <ul className={styles.songList} aria-label="Songs" aria-busy={opening}>
          {filtered.map(song => {
            const number = songNumber(song);
            return (
              <li key={song.id}>
                <button id={"song-option-" + song.id} type="button" onClick={() => void openSong(song.id)} disabled={opening} className={styles.songRow}>
                  <span className={styles.numberTile}>{number || <IconMusic size={18} />}</span>
                  <span className={styles.rowText}>
                    <span className={styles.rowTitle} lang="ctd">{song.title}</span>
                    {song.author && <span className={styles.rowAuthor}>{song.author}</span>}
                  </span>
                  <span className={styles.chevron} aria-hidden="true">›</span>
                </button>
              </li>
            );
          })}
        </ul>}
      </section>
    </div>
  );
}
