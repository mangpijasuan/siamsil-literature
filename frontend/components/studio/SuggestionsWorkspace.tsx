"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import BrandWordmark from "@/components/BrandWordmark";
import { wordDiff, type Piece } from "./edit";
import {
  groupBySource, languages, STATUS_ICON, STATUS_LABEL, type SuggestionDetail, type SuggestionItem, type SuggestionPage,
  type StoredMatch, type SuggestionSummary,
} from "./suggestionTypes";

type Failure = { code: string; message: string } | null;
type Filters = { review_status: string; kind: string; system: string };
const START: Filters = { review_status: "pending", kind: "", system: "" };
const REASON: Record<string, string> = {
  wrong: "Wrong", not_tedim: "Not Tedim", unclear: "Unclear", spam: "Spam or abuse", duplicate: "Duplicate", other: "Other",
  needs_source: "Needs a source", needs_discussion: "Needs discussion", later: "Later",
};

async function call<T>(path: string): Promise<{ ok: true; data: T } | { ok: false; error: NonNullable<Failure> }> {
  try {
    const response = await fetch(path, { cache: "no-store", credentials: "same-origin", redirect: "error" });
    const body = await response.json().catch(() => null);
    if (response.ok) return { ok: true, data: body as T };
    return { ok: false, error: { code: String(body?.error?.code ?? "unavailable"), message: String(body?.error?.message ?? "The review service is unavailable. Try again shortly.") } };
  } catch {
    return { ok: false, error: { code: "unavailable", message: "The review service could not be reached." } };
  }
}

function query(filters: Filters, before?: string): string {
  const params = new URLSearchParams({ limit: "50" });
  for (const [name, value] of Object.entries(filters)) if (value) params.set(name, value);
  if (before) params.set("before", before);
  return params.toString();
}

function Status({ status }: { status: string }) {
  return <span className={`studio-badge studio-badge-${status === "pending" ? "in-review" : status}`}><span aria-hidden="true">{STATUS_ICON[status]}</span> {STATUS_LABEL[status] ?? status}</span>;
}

/** Struck-through removed words and underlined added words: the difference never relies on colour alone. */
function Pieces({ pieces, lang }: { pieces: Piece[]; lang: string }) {
  return <span lang={lang}>{pieces.map((p, i) => p.kind === "same" ? <span key={i}>{p.text}</span>
    : <span key={i} className={p.kind === "removed" ? "studio-diff-removed" : "studio-diff-added"}>{p.text}</span>)}</span>;
}

const age = (iso: string) => new Date(iso).toLocaleString();

export default function SuggestionsWorkspace() {
  const [filters, setFilters] = useState<Filters>(START);
  const [items, setItems] = useState<SuggestionItem[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [more, setMore] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [listError, setListError] = useState<Failure>(null);
  const [summary, setSummary] = useState<SuggestionSummary | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<SuggestionDetail | null>(null);
  const [matches, setMatches] = useState<StoredMatch[] | null>(null);
  const [matchError, setMatchError] = useState<Failure>(null);
  const [detailError, setDetailError] = useState<Failure>(null);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [pane, setPane] = useState<"list" | "detail">("list");
  const [ended, setEnded] = useState(false);
  const listRequest = useRef(0);
  const detailRequest = useRef(0);
  const backRef = useRef<HTMLButtonElement>(null);
  const rowRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const endSession = useCallback(() => {
    // Nothing from the readers' text stays in this page once the session is over.
    listRequest.current += 1; detailRequest.current += 1;
    setItems([]); setMore(null); setDetail(null); setMatches(null); setSummary(null); setSelected(null); setEnded(true);
  }, []);

  const load = useCallback(async (reset: boolean, before?: string) => {
    const id = ++listRequest.current;
    setLoading(true); setListError(null);
    if (reset) { setItems([]); setMore(null); }
    const result = await call<SuggestionPage>(`/studio/api/suggestions?${query(filters, before)}`);
    if (id !== listRequest.current) return;
    setLoading(false);
    if (!result.ok) {
      if (result.error.code === "session_expired") return endSession();
      return setListError(result.error);
    }
    setCounts(result.data.counts);
    setItems((current) => (reset ? result.data.items : [...current, ...result.data.items]));
    const last = result.data.items[result.data.items.length - 1];
    setMore(result.data.items.length >= 50 && last ? last.created_at : null);
  }, [filters, endSession]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => void load(true));
    return () => cancelAnimationFrame(frame);
  }, [load]);

  useEffect(() => {
    let live = true;
    void call<SuggestionSummary>("/studio/api/suggestions/summary").then((result) => {
      if (!live) return;
      if (result.ok) setSummary(result.data);
      else if (result.error.code === "session_expired") endSession();
    });
    return () => { live = false; };
  }, [endSession]);

  // A page restored from the back-forward cache after sign-out must not show private data.
  useEffect(() => {
    const restored = (event: PageTransitionEvent) => { if (event.persisted) { endSession(); window.location.reload(); } };
    window.addEventListener("pageshow", restored);
    return () => window.removeEventListener("pageshow", restored);
  }, [endSession]);

  async function open(id: string) {
    const request = ++detailRequest.current;
    setSelected(id); setDetail(null); setMatches(null); setDetailError(null); setMatchError(null); setPane("detail");
    requestAnimationFrame(() => backRef.current?.focus());
    const found = await call<SuggestionDetail>(`/studio/api/suggestions/${id}`);
    if (request !== detailRequest.current) return;
    if (!found.ok) {
      if (found.error.code === "session_expired") return endSession();
      return setDetailError(found.error);
    }
    setDetail(found.data);
    const stored = await call<{ matches: StoredMatch[] }>(`/studio/api/suggestions/${id}/matches`);
    if (request !== detailRequest.current) return;
    if (stored.ok) setMatches(stored.data.matches);
    else if (stored.error.code === "session_expired") endSession();
    else setMatchError(stored.error);
  }

  function closeDetail() {
    detailRequest.current += 1;
    setPane("list");
    const id = selected;
    requestAnimationFrame(() => (id ? rowRefs.current[id]?.focus() : undefined));
  }

  async function signOut() {
    setSignOutError(null);
    try {
      const response = await fetch("/studio/logout", { method: "POST", headers: { "x-studio-request": "1" }, cache: "no-store", credentials: "same-origin", redirect: "error" });
      // A 401 means the session was already gone; any other failure means it may still be live, so say so and stay.
      if (!response.ok && response.status !== 401) throw new Error("sign-out");
    } catch {
      setSignOutError("Sign out did not complete, so your session may still be active. Try again.");
      return;
    }
    endSession();
    window.location.replace("/studio/signed-out");
  }

  if (ended) {
    return (
      <main className="studio-plain" role="alert">
        <BrandWordmark />
        <h1>Session ended</h1>
        <p>Your session has ended, and nothing from it remains on this page.</p>
        <p><a className="studio-button" href="/studio/login">Sign in again</a></p>
      </main>
    );
  }

  const groups = groupBySource(items);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return (
    <div className="studio-shell" data-pane={pane}>
      <header className="studio-header">
        <BrandWordmark />
        <span className="studio-title">Owner review<span className="studio-private"> (private)</span></span>
        <nav className="studio-areas" aria-label="Studio areas">
          <a className="studio-button" href="/studio">Senses</a>
          <a className="studio-button" href="/studio/suggestions" aria-current="page">Reader suggestions{summary ? ` (${summary.waiting})` : ""}</a>
        </nav>
        <button type="button" className="studio-button studio-signout" onClick={signOut}>Sign out</button>
      </header>
      {signOutError ? <p role="alert" className="studio-error studio-signout-error">{signOutError}</p> : null}
      <div className="studio-body">
        <div className="studio-grid">
          <aside className="studio-pane studio-filters" aria-label="Filters">
            <details className="studio-filter-drawer" open>
              <summary>Filters</summary>
              <label>Status
                <select value={filters.review_status} onChange={(e) => setFilters({ ...filters, review_status: e.target.value })}>
                  {Object.entries(STATUS_LABEL).map(([value, name]) => <option key={value} value={value}>{name}{counts[value] !== undefined ? ` (${counts[value]})` : ""}</option>)}
                </select></label>
              <label>Kind
                <select value={filters.kind} onChange={(e) => setFilters({ ...filters, kind: e.target.value })}>
                  <option value="">Any</option><option value="edit">Suggested edit</option><option value="good">Good mark</option>
                </select></label>
              <label>Model
                <select value={filters.system} onChange={(e) => setFilters({ ...filters, system: e.target.value })}>
                  <option value="">Any</option>
                  {(summary?.by_system ?? []).filter((s) => s.system).map((s) => <option key={s.system} value={s.system ?? ""}>{s.system}</option>)}
                </select></label>
              <button type="button" className="studio-link" onClick={() => setFilters(START)}>Reset filters</button>
            </details>
            {summary ? (
              <section aria-label="Good marks and edits by model" className="studio-progress">
                <h2>By model</h2>
                <p className="studio-meta">{summary.note}</p>
                <ul>{summary.by_system.map((s) => <li key={s.system ?? "none"}>{s.system ?? "Unknown model"}: {s.good} good, {s.edit} suggested {s.edit === 1 ? "edit" : "edits"}</li>)}</ul>
                <p className="studio-meta">{summary.waiting} waiting{summary.oldest_waiting ? `, the oldest from ${age(summary.oldest_waiting)}` : ""}.</p>
              </section>
            ) : null}
          </aside>

          <section className="studio-pane studio-list" aria-label="Reader suggestions">
            <p className="studio-count" aria-live="polite">{loading && items.length === 0 ? "Loading…" : `${items.length}${more ? "+" : ""} of ${total || items.length} shown`}</p>
            {listError ? <p role="alert" className="studio-error">{listError.message}</p> : null}
            {groups.map((group) => (
              <section key={group.key} className="studio-group" aria-label="Suggestions for one source text">
                {group.items.length > 1 || group.items[0].crowded ? (
                  <p className="studio-meta studio-group-head">
                    {group.items[0].same_source} waiting for this source text
                    {group.items[0].crowded ? <strong className="studio-crowded"> ⚠ Unusually many: check for abuse.</strong> : null}
                  </p>
                ) : null}
                <ul className="studio-rows">
                  {group.items.map((row) => (
                    <li key={row.id}>
                      <button type="button" ref={(el) => { rowRefs.current[row.id] = el; }} className="studio-row studio-suggestion-row" aria-current={row.id === selected ? "true" : undefined} onClick={() => void open(row.id)}>
                        <span className="studio-row-head studio-clip" lang={languages(row.direction).source}>{row.source_text}</span>
                        <span className="studio-row-id">{row.kind === "edit" ? "Suggested edit" : "Good mark"} · {row.direction === "en-ctd" ? "English to Zomi" : "Zomi to English"} · {row.system ?? "unknown model"} · {age(row.created_at)}</span>
                        <Status status={row.review_status} />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {!loading && items.length === 0 && !listError ? <p className="studio-empty">Nothing here with these filters.</p> : null}
            {more ? <button type="button" className="studio-button studio-more" disabled={loading} onClick={() => void load(false, more)}>{loading ? "Loading…" : "Load more"}</button> : null}
          </section>

          <section className="studio-pane studio-detail" aria-label="Suggestion detail">
            <button type="button" ref={backRef} className="studio-link studio-back" onClick={closeDetail}>← Back to list</button>
            {detailError ? <p role="alert" className="studio-error">{detailError.message}</p> : null}
            {!selected && !detailError ? <p className="studio-empty">Choose a suggestion to see it here.</p> : null}
            {selected && !detail && !detailError ? <p>Loading…</p> : null}
            {detail ? <Detail detail={detail} matches={matches} matchError={matchError} /> : null}
          </section>
        </div>
      </div>
    </div>
  );
}

function Detail({ detail, matches, matchError }: { detail: SuggestionDetail; matches: StoredMatch[] | null; matchError: Failure }) {
  const { item, others, history } = detail;
  const lang = languages(item.direction);
  const diff = item.proposed_text ? wordDiff(item.output_text, item.proposed_text) : null;
  return (
    <article className="studio-article">
      <h2>{item.kind === "edit" ? "Suggested edit" : "Good mark"}</h2>
      <p><Status status={item.review_status} /> <span className="studio-meta">{item.direction === "en-ctd" ? "English to Zomi" : "Zomi to English"} · {item.system ?? "unknown model"}{item.system_version ? ` ${item.system_version}` : ""} · {age(item.created_at)} · version {item.row_version}</span></p>
      <p className="studio-note" role="note">Read-only for now. This text comes from a reader: anyone can send it, it has not been checked, and it is never added to the dictionary or used for training.</p>
      {item.review_status !== "pending" && item.decision_reason_code ? <p className="studio-meta">Decision reason: {REASON[item.decision_reason_code] ?? item.decision_reason_code}{item.decision_note ? ` · ${item.decision_note}` : ""}</p> : null}
      <h3>Source text</h3>
      <p className="studio-text" lang={lang.source}>{item.source_text}</p>
      <div className="studio-compare">
        <section aria-label="Shown to the reader"><h3>Shown to the reader</h3><p className="studio-text" lang={lang.output}>{diff ? <Pieces pieces={diff.before} lang={lang.output} /> : item.output_text}</p></section>
        {diff ? (
          <section aria-label="Reader's suggestion"><h3>Reader&apos;s suggestion</h3><p className="studio-text" lang={lang.output}><Pieces pieces={diff.after} lang={lang.output} /></p></section>
        ) : <section aria-label="Reader's suggestion"><h3>Reader&apos;s suggestion</h3><p className="studio-empty">The reader marked this translation Good and suggested no change.</p></section>}
      </div>
      {diff ? <p className="studio-meta">Struck-through words were removed by the reader; underlined words were added.</p> : null}

      <section><h3>Stored matches for the source text</h3>
        {matchError ? <p role="alert" className="studio-error">Stored matches could not be loaded. {matchError.message}</p>
          : matches === null ? <p>Loading…</p>
          : matches.length === 0 ? <p className="studio-empty">Siamsil stores no match for this text.</p>
          : <ul className="studio-matches">{matches.map((m, i) => (
              <li key={i}><span className="studio-meta">{m.label ?? m.source}{m.verified ? " · verified" : " · not verified"}{m.reference ? ` · ${m.reference}` : ""}</span>
                <span lang="en"> {m.english}</span><span lang="ctd"> {m.zomi}</span></li>))}</ul>}
        <p className="studio-meta">A lookup to compare against, never a judgement of the reader&apos;s wording.</p>
      </section>

      <section><h3>Other proposals for this source text</h3>
        {others.length === 0 ? <p className="studio-empty">None.</p> : (
          <>
            <p className="studio-meta">{others.length} other{others.length === 1 ? "" : "s"}. Agreement between readers is not evidence on its own: it can be arranged.</p>
            <ul className="studio-others">{others.slice(0, 10).map((o) => (
              <li key={o.id}><span className="studio-meta">{o.kind === "edit" ? "Edit" : "Good"} · {STATUS_LABEL[o.review_status] ?? o.review_status} · {o.system ?? "unknown model"} · {age(o.created_at)}</span>
                {o.proposed_text ? <span lang={lang.output}> {o.proposed_text}</span> : null}</li>))}</ul>
            {others.length > 10 ? <p className="studio-meta">{others.length - 10} more not shown.</p> : null}
          </>)}
      </section>

      <section><h3 id="studio-history" tabIndex={-1}>History</h3>
        {history.length === 0 ? <p className="studio-empty">No decisions recorded yet.</p> : (
          <ol className="studio-history">{history.map((h, i) => (
            <li key={i}><span className="studio-meta">{age(h.created_at)}</span> {h.action} · {STATUS_LABEL[h.from_status] ?? h.from_status} → {STATUS_LABEL[h.to_status] ?? h.to_status}
              {h.reason_code ? ` · ${REASON[h.reason_code] ?? h.reason_code}` : ""} · {h.actor_code}{h.note ? ` · ${h.note}` : ""}</li>))}</ol>)}
      </section>
    </article>
  );
}
