"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { IconMusic, IconSearch } from "@/components/Icons";
import Skeleton from "@/components/Skeleton";
import StatusNotice from "@/components/StatusNotice";
import styles from "./SongsClient.module.css";

type Song = { id: string; title: string; lyrics?: string; number?: string | number | null; author?: string | null; source?: string | null; reviewed?: boolean };
type SongsResponse = { songs: Song[] };

function songNumber(song: Song) {
  return song.number == null ? "" : String(song.number).trim();
}

export default function SongsClient() {
  const [songs, setSongs] = useState<Song[]>([]);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState<Song | null>(null);
  const [songError, setSongError] = useState("");
  const [opening, setOpening] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  const [fontSize, setFontSize] = useState(18);
  const [attempt, setAttempt] = useState(0);
  const detailRequest = useRef<AbortController | null>(null);
  const listScroll = useRef(0);
  const lastOpened = useRef<string | null>(null);
  const returning = useRef(false);
  const readerHeading = useRef<HTMLHeadingElement>(null);
  const listHeading = useRef<HTMLHeadingElement>(null);

  const openSong = useCallback(async (id: string, fromList = true) => {
    listScroll.current = fromList ? window.scrollY : 0;
    lastOpened.current = fromList ? id : null;
    detailRequest.current?.abort();
    const controller = new AbortController();
    detailRequest.current = controller;
    setOpening(true);
    setSongError("");
    try {
      const response = await fetch("/api/songs?id=" + encodeURIComponent(id), { cache: "no-store", signal: controller.signal });
      if (!response.ok) throw new Error("Song unavailable");
      const data: unknown = await response.json();
      if (!data || typeof data !== "object" || !("song" in data) || !data.song || typeof data.song !== "object" || !("lyrics" in data.song) || typeof data.song.lyrics !== "string") throw new Error("Invalid song");
      if (!controller.signal.aborted) setActive(data.song as Song);
    } catch {
      if (!controller.signal.aborted) setSongError("Please choose it again in a moment.");
    } finally {
      if (detailRequest.current === controller && !controller.signal.aborted) setOpening(false);
    }
  }, []);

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
        setSongs(data.songs.filter(song => typeof song.id === "string" && typeof song.title === "string"));
        setStatus("ready");
        // Site search deep links still open exactly one song.
        const linked = new URLSearchParams(window.location.search).get("song");
        if (linked && data.songs.some(song => song.id === linked)) void openSong(linked, false);
      })
      .catch(() => { if (!controller.signal.aborted) setStatus("unavailable"); });
    return () => {
      controller.abort();
      detailRequest.current?.abort();
    };
  }, [attempt, openSong]);

  useEffect(() => {
    if (active) {
      // A selected song is a new reading view, not the old scrolled list.
      window.scrollTo({ top: 0, behavior: "instant" });
      readerHeading.current?.focus({ preventScroll: true });
    } else if (returning.current) {
      returning.current = false;
      // Keep the search query and return to the chosen row, even a long way down the list.
      window.scrollTo({ top: listScroll.current, behavior: "instant" });
      const row = lastOpened.current ? document.getElementById("song-option-" + lastOpened.current) : null;
      (row ?? listHeading.current)?.focus({ preventScroll: true });
    }
  }, [active]);

  const retryCatalog = () => { setStatus("loading"); setAttempt(n => n + 1); };
  const filtered = useMemo(() => songs.filter(song =>
    [song.title, song.number, song.author].some(value => String(value ?? "").toLowerCase().includes(query.trim().toLowerCase()))
  ), [songs, query]);

  function returnToList() {
    returning.current = true;
    setActive(null);
  }

  if (active) {
    const number = songNumber(active);
    const metadata = [number && "No. " + number, active.source].filter(Boolean).join(" · ");
    return (
      <div className={styles.page}>
        <article className={styles.reader} aria-labelledby="song-title">
          <div className={styles.readerToolbar}>
            <button type="button" className={styles.back} onClick={returnToList}>
              <span aria-hidden="true">←</span> All songs
            </button>
            <div className={styles.fontControls} role="group" aria-label="Lyrics text size">
              <button type="button" onClick={() => setFontSize(n => Math.max(15, n - 2))} disabled={fontSize <= 15} aria-label="Decrease lyrics font size">A−</button>
              <span className={styles.fontValue} aria-live="polite">{fontSize}px</span>
              <button type="button" onClick={() => setFontSize(n => Math.min(32, n + 2))} disabled={fontSize >= 32} aria-label="Increase lyrics font size">A+</button>
            </div>
          </div>
          <header className={styles.songHeader}>
            {metadata && <p className={styles.songMeta}>{metadata}</p>}
            <h1 id="song-title" ref={readerHeading} tabIndex={-1} className={styles.songTitle} lang="ctd">{active.title}</h1>
            {active.author && <p className={styles.songAuthor}>{active.author}</p>}
            {!active.reviewed && <div className={styles.reviewNotice} role="note">
              <strong>Unreviewed preview</strong><span>Text may contain errors.</span>
            </div>}
          </header>
          <div className={styles.lyrics} lang="ctd" style={{ fontSize }}>{active.lyrics}</div>
        </article>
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
        {status === "loading" && <Skeleton label="Loading the song catalog" title={false} lines={0} cards={4} className="songs-skeleton" />}
        {status === "unavailable" && <StatusNotice tone="unavailable" title="The song catalog isn't connected yet" onRetry={retryCatalog}>Songs appear here once the authorized songbook is connected. You can try again now or come back later.</StatusNotice>}
        {status === "ready" && songs.length > 0 && <p className={styles.count} role="status">{query.trim() ? filtered.length + " of " + songs.length + " songs" : songs.length + (songs.length === 1 ? " song" : " songs")}</p>}
        {status === "ready" && songs.length === 0 && <StatusNotice tone="empty" title="No songs yet">Song lyrics are awaiting import from the authorized songbook.</StatusNotice>}
        {status === "ready" && songs.length > 0 && filtered.length === 0 && <StatusNotice tone="empty" title="No matching songs" actions={<button type="button" onClick={() => setQuery("")}>Clear search</button>}>Try a different title, number or author.</StatusNotice>}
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
