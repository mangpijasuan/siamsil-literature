"use client";

import { useEffect, useMemo, useState } from "react";
import PageBand from "@/components/PageBand";
import Skeleton from "@/components/Skeleton";
import StatusNotice from "@/components/StatusNotice";

type Song = { id: string; title: string; lyrics?: string; number?: string | number; author?: string; source?: string; reviewed?: boolean };
type SongsResponse = { songs: Song[] };

export default function SongsClient() {
  const [songs, setSongs] = useState<Song[]>([]);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState<Song | null>(null);
  const [songError, setSongError] = useState("");
  const [opening, setOpening] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  const [fontSize, setFontSize] = useState(19);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/songs", { signal: controller.signal, cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw new Error("Song catalog unavailable");
        return response.json() as Promise<SongsResponse>;
      })
      .then(data => {
        if (!Array.isArray(data.songs)) throw new Error("Invalid song catalog");
        setSongs(data.songs.filter(song => typeof song.id === "string" && typeof song.title === "string"));
        setStatus("ready");
        // A link to one song (from the site search): /songs?song=<id> opens it.
        const linked = new URLSearchParams(window.location.search).get("song");
        if (linked && data.songs.some(song => song.id === linked)) void openSong(linked);
      })
      .catch(() => { if (!controller.signal.aborted) setStatus("unavailable"); });
    return () => controller.abort();
  }, [attempt]);
  const retryCatalog = () => { setStatus("loading"); setAttempt(n => n + 1); };

  const filtered = useMemo(() => songs.filter(song =>
    [song.title, song.number, song.author].some(value => String(value ?? "").toLowerCase().includes(query.trim().toLowerCase()))
  ), [songs, query]);
  async function openSong(id: string) {
    setOpening(true); setSongError("");
    try {
      const response = await fetch(`/api/songs?id=${encodeURIComponent(id)}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Song unavailable");
      const data: unknown = await response.json();
      if (!data || typeof data !== "object" || !("song" in data) || !data.song || typeof data.song !== "object" || !("lyrics" in data.song) || typeof data.song.lyrics !== "string") throw new Error("Invalid song");
      setActive(data.song as Song);
    } catch { setSongError("Please choose it again in a moment."); }
    finally { setOpening(false); }
  }

  return (
    <>
    <PageBand back={{ href: "/library", label: "Zomi Library" }} kicker="Siamsil Library · Free" title="Zomi Songs & Hymns" intro="La leh Phatna Late — preserve and read Zomi worship songs." />
    <div style={{ maxWidth: 960, margin: "0 auto", padding: "28px 20px 100px", color: "var(--ds-ink)" }}>
      {active ? (
        <article style={{ background: "var(--surface)", borderRadius: 18, padding: "24px 22px" }}>
          <button type="button" onClick={() => setActive(null)} style={{ marginBottom: 20 }}>← All songs</button>
          {!active.reviewed && <p role="note">Unreviewed preview: the extracted text may contain errors.</p>}
          <h2 className="font-playfair" style={{ fontSize: 28 }}>{active.title}</h2>
          <p style={{ opacity: .7, margin: "8px 0 20px" }}>{[active.number && `No. ${active.number}`, active.author].filter(Boolean).join(" · ")}</p>
          <div style={{ display: "flex", gap: 12, marginBottom: 22 }}>
            <button type="button" onClick={() => setFontSize(n => Math.max(15, n - 2))} aria-label="Decrease lyrics font size">A−</button>
            <button type="button" onClick={() => setFontSize(n => Math.min(32, n + 2))} aria-label="Increase lyrics font size">A+</button>
          </div>
          <div style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", lineHeight: 1.95, fontSize }}>{active.lyrics}</div>
          {active.source && <p style={{ opacity: .65, marginTop: 32, fontSize: 12 }}>Source: {active.source}</p>}
        </article>
      ) : (
        <section>
          <label htmlFor="song-search" style={{ display: "block", fontWeight: 600, marginBottom: 8 }}>Search songs</label>
          <input id="song-search" type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Song title, number, or author…" style={{ width: "100%", padding: 15, border: "1px solid #bcbcbc", borderRadius: 12, background: "var(--surface)", color: "var(--ds-ink)" }} />
          {status === "loading" && <Skeleton label="Loading the song catalog" title={false} lines={0} cards={4} className="songs-skeleton" />}
          {status === "unavailable" && <StatusNotice tone="unavailable" title="The song catalog isn't connected yet" onRetry={retryCatalog}>Songs appear here once the authorized songbook is connected. You can try again now or come back later.</StatusNotice>}
          {status === "ready" && songs.length > 0 && <p style={{ margin: "18px 0" }}>{filtered.length} {filtered.length === 1 ? "song" : "songs"}</p>}
          {status === "ready" && songs.length === 0 && <StatusNotice tone="empty" title="No songs yet">Song lyrics are awaiting import from the authorized songbook.</StatusNotice>}
          {status === "ready" && songs.length > 0 && filtered.length === 0 && <StatusNotice tone="empty" title="No matching songs" actions={<button type="button" onClick={() => setQuery("")}>Clear search</button>}>Try a different title, number or author.</StatusNotice>}
          {songError && <StatusNotice tone="error" title="This song couldn't be opened" compact>{songError}</StatusNotice>}
          {opening && <p role="status">Opening song…</p>}
          <div style={{ display: "grid", gap: 10 }}>
            {filtered.map(song => (
              <button key={song.id} type="button" onClick={() => openSong(song.id)} disabled={opening} style={{ textAlign: "left", background: "var(--surface)", color: "var(--ds-ink)", border: "1px solid #dbdbdb", borderRadius: 12, padding: 18, cursor: "pointer" }}>
                <strong>{song.number ? `${song.number}. ` : ""}{song.title}</strong>
                {song.author && <div style={{ fontSize: 13, opacity: .65, marginTop: 5 }}>{song.author}</div>}
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
    </>
  );
}
