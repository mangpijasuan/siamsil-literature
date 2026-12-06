"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { TranslateMatch } from "@/lib/api";
import { suggestZomiWords } from "@/lib/api";
import { useWordCompletions } from "@/lib/useWordCompletions";
import { completeTrailingWord, completionPrefix, usefulCompletions } from "@/lib/wordComplete";
import { pushHistory, useRecentSearches } from "@/lib/localData";
import { IconSwap } from "@/components/Icons";
import ExperimentalTranslation from "@/components/ExperimentalTranslation";
import SpellingSuggestions from "@/components/SpellingSuggestions";
import {
  type Direction,
  isCurrentLookup,
  definitionGroups,
  isLongText,
  looksEnglish,
  languageOptions,
  languages,
  matchProvenance,
  orientPair,
  reverseDirection,
  selectLanguage,
  swapState,
  translateHref,
} from "@/lib/translate";

const MAX_LENGTH = 500;
const VISIBLE_ALTERNATES = 5;
// English starters always use English → Zomi; no fabricated Zomi starter text.
const EXAMPLES = ["water", "thank you", "good morning", "family", "school"];
// Zomi input only: phones already complete English, and nothing completes Zomi.
const completeZomi = (prefix: string) => suggestZomiWords(prefix).then((data) => data.words.map((item) => item.word));

function IconCopy() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}
function IconInfo() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" /><path d="M12 16v-4" /><path d="M12 8h.01" />
    </svg>
  );
}
const SOON: Array<{ id: string; label: string; message: string; path: string }> = [
  { id: "live", label: "Live translate", message: "Live translation is planned. It is not available yet.", path: "M12 3a3 3 0 0 1 3 3v4a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3" },
  { id: "camera", label: "Camera", message: "Camera translation is planned. It is not available yet.", path: "M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" },
  { id: "practice", label: "Practice", message: "Practice is planned. It is not available yet.", path: "M2 9l10-5 10 5-10 5zM6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5" },
];

function SoonIcon({ path }: { path: string }) {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>;
}

function IconClose() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function MatchBadges({ match }: { match: TranslateMatch }) {
  const { source, status } = matchProvenance(match);
  const statusClass = status === "Verified" ? "tr-chip-verified" : status === "Published text" ? "" : "tr-chip-unverified";
  return <><span className="tr-chip">{source}</span><span className={`tr-chip ${statusClass}`}>{status}</span></>;
}

export default function TranslateClient({
  query,
  direction,
  initialResults,
  error,
}: {
  query: string;
  /** The direction these results were looked up in (from the URL). */
  direction: Direction;
  initialResults: TranslateMatch[];
  error: string | null;
}) {
  const router = useRouter();
  const [text, setText] = useState(query);
  // The selector can run ahead of the results while a lookup loads; results and their
  // labels always use `direction`, so they never show one direction's text under the other's names.
  const [selected, setSelected] = useState<Direction>(direction);
  const [copied, setCopied] = useState(false);
  // Longer text is kept in this page only and never put in the address bar (history, logs, referrers).
  const [localLong, setLocalLong] = useState<{ text: string; direction: Direction } | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [soonNote, setSoonNote] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const recent = useRecentSearches("translate");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // The input grows with what is typed or pasted (up to the CSS maximum, then it scrolls), so a paragraph is not cut to three lines.
  useEffect(() => {
    const field = inputRef.current;
    if (!field) return;
    field.style.height = "auto";
    field.style.height = `${field.scrollHeight}px`;
  }, [text]);
  const zomiInput = selected === "ctd-en";
  const typedPrefix = zomiInput ? completionPrefix(text) : null;
  const completions = usefulCompletions(useWordCompletions(typedPrefix, completeZomi), typedPrefix ?? "");

  useEffect(() => {
    if (query) pushHistory("translate", query);
    // An older link that carried long text in the address: drop it from the visible URL.
    if (query && isLongText(query)) window.history.replaceState(null, "", translateHref("", direction));
  }, [query, direction]);

  const currentLookup = isCurrentLookup(text, selected, query, direction);
  const showLookup = currentLookup && !pending;
  const longLookup = !!localLong && text.trim() === localLong.text && selected === localLong.direction;
  const primary = showLookup ? initialResults[0] ?? null : null;
  const shown = languages(direction);
  const chosen = languages(selected);
  const primarySides = primary ? orientPair(primary, direction) : null;
  const definitions = showLookup && !isLongText(query) ? definitionGroups(initialResults) : [];
  const defined = new Set(definitions.flatMap((group) => group.items));
  // Dictionary entries shown in the Definitions card are not repeated under "Other matches".
  const alternates = showLookup ? initialResults.slice(1).filter((match) => !defined.has(match)) : [];
  const shownAlternates = showAll ? alternates : alternates.slice(0, VISIBLE_ALTERNATES);

  function submit(next: string, nextDirection: Direction = selected) {
    if (pending || next.length > MAX_LENGTH) return;
    if (isLongText(next)) {
      setLocalLong({ text: next.trim(), direction: nextDirection });
      window.history.replaceState(null, "", translateHref("", nextDirection));
      return;
    }
    setLocalLong(null);
    startTransition(() => {
      router.push(translateHref(next, nextDirection));
    });
  }

  function swap() {
    // Offer the shown translation as the new input only while it belongs to the typed text.
    const target = primarySides && text.trim() === query && selected === direction ? primarySides.target : null;
    const next = swapState(text, selected, target);
    setSelected(next.direction);
    setText(next.text);
    submit(next.text, next.direction);
  }

  function pickLanguage(side: "source" | "target", code: string) {
    const next = selectLanguage(selected, side, code);
    if (next !== selected) {
      setSelected(next);
      setCopied(false);
    }
  }

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard may be blocked */
    }
  }

  return (
    <div className="tr-root tr-workbench-page">
      <h1 className="tr-sr-only">Siamsil Translate</h1>

      <div className="tr-body tr-workbench-body">
        <form className="tr-workbench" onSubmit={(event) => { event.preventDefault(); submit(text); }}>
        <div className="tr-language-bar" role="group" aria-label="Translation direction">
          <div className="tr-language-picker">
            <label htmlFor="tr-source-language">Source language</label>
            <select id="tr-source-language" data-testid="source-language" value={chosen.source.code} onChange={event => pickLanguage("source", event.target.value)} disabled={pending}>
              {languageOptions("source").map(lang => <option key={lang.code} value={lang.code}>{lang.pickerName}</option>)}
            </select>
            <div className="tr-language-pills" role="group" aria-label="Quick source choices">{languageOptions("source").map(lang => <button key={lang.code} type="button" aria-pressed={chosen.source.code === lang.code} className="tr-language-pill" onClick={() => pickLanguage("source", lang.code)} disabled={pending}>{lang.name}</button>)}</div>
          </div>
          <button
            type="button"
            className="tr-swap"
            onClick={swap}
            aria-label={`Swap languages. Now ${chosen.source.name} to ${chosen.target.name}`}
            title="Swap languages"
            disabled={pending || reverseDirection(selected) === selected}
          >
            <IconSwap />
          </button>
          <div className="tr-language-picker">
            <label htmlFor="tr-target-language">Target language</label>
            <select id="tr-target-language" data-testid="target-language" value={chosen.target.code} onChange={event => pickLanguage("target", event.target.value)} disabled={pending}>
              {languageOptions("target").map(lang => <option key={lang.code} value={lang.code}>{lang.pickerName}</option>)}
            </select>
            <div className="tr-language-pills" role="group" aria-label="Quick target choices">{languageOptions("target").map(lang => <button key={lang.code} type="button" aria-pressed={chosen.target.code === lang.code} className="tr-language-pill" onClick={() => pickLanguage("target", lang.code)} disabled={pending}>{lang.name}</button>)}</div>
          </div>
        </div>
        <div className="tr-workbench-panels">
          <section className="tr-source-panel" aria-label={`${chosen.source.name} source text`}>
          <label className="tr-panel-label" htmlFor="tr-source-input">Enter {chosen.source.name} text</label>
          <textarea
            id="tr-source-input"
            ref={inputRef}
            className="tr-input"
            value={text}
            maxLength={MAX_LENGTH}
            rows={1}
            readOnly={pending}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                if (text.trim() && !pending) submit(text);
              }
            }}
            placeholder="Enter text"
            aria-label={`${chosen.source.name} text to look up`}
            lang={chosen.source.code}
          />
          {!pending && completions.length > 0 && (
            <div className="tr-completions" role="group" aria-label="Complete the Zomi word">
              {completions.map((word) => (
                <button
                  key={word}
                  type="button"
                  className="tr-completion"
                  lang="ctd"
                  onClick={() => {
                    setText(completeTrailingWord(text, word).slice(0, MAX_LENGTH));
                    inputRef.current?.focus();
                  }}
                >
                  {word}
                </button>
              ))}
            </div>
          )}
          {zomiInput && !pending && looksEnglish(text) && (
            <p className="tr-direction-hint" role="status">
              This looks like English, but the direction is Zomi → English.{" "}
              <button type="button" className="tr-link" onClick={() => setSelected("en-ctd")}>Switch to English → Zomi</button>
            </p>
          )}
          {zomiInput && !pending && !looksEnglish(text) && <SpellingSuggestions value={text} onChange={setText} />}
          <div className="tr-input-bar">
            <span className="tr-count" aria-live="polite">{text.length}/{MAX_LENGTH} characters</span>
            {text && (
              <button type="button" className="tr-clear" onClick={() => { setText(""); submit(""); inputRef.current?.focus(); }} aria-label="Clear text and translation" disabled={pending}>
                <IconClose /> <span>Clear</span>
              </button>
            )}
            <button type="button" className="tr-mic" aria-disabled="true" aria-label="Voice input, coming soon" title="Voice input is planned. It is not available yet." onClick={() => setSoonNote("Voice input is planned. It is not available yet.")}>
              <SoonIcon path={SOON[0].path} />
            </button>
            <button type="submit" className="tr-submit" disabled={!text.trim() || text.length > MAX_LENGTH || pending}>
              {pending ? "Looking up…" : "Translate"}
            </button>
          </div>
          {text.length > MAX_LENGTH && <p className="tr-workbench-warning" role="status">Shorten the text to {MAX_LENGTH} characters before looking it up.</p>}
          </section>
          <section className="tr-output-panel" aria-label={`${chosen.target.name} translation output`} aria-live="polite" aria-busy={pending}>
            <div className="tr-panel-label">{chosen.target.name} · Translation</div>
            {pending ? <p className="tr-output-placeholder" role="status">Looking up {chosen.source.name} → {chosen.target.name}…</p> :
              showLookup && error ? <div className="tr-error" role="alert">{error}{" "}<button type="button" className="tr-retry" onClick={() => startTransition(() => router.refresh())}>Try again</button></div> :
              longLookup ? <p className="tr-output-placeholder">Longer text is not stored or put in the page address. It is translated below by the experimental machine translation, if it is available.</p> :
              primary && primarySides ? <>
                <p className="tr-output-text" lang={shown.target.code}>{primarySides.target}</p>
                <p className="tr-matched-source"><strong>Matched source:</strong> <span lang={shown.source.code}>{primarySides.source}</span></p>
                <div className="tr-output-provenance"><MatchBadges match={primary} />{primary.label && primary.source === "bible" && <span className="tr-match-note">{primary.label}</span>}{primary.reference && <span className="tr-reference">{primary.reference}</span>}</div>
                <div className="tr-output-actions"><button type="button" className="tr-action" onClick={() => copy(primarySides.target)}><IconCopy /> {copied ? "Copied" : `Copy ${shown.target.name}`}</button></div>
              </> : showLookup ? isLongText(query) ? <div className="tr-output-empty"><p className="tr-empty-title">No stored match for longer text</p><p className="tr-empty-text">Stored matches are for single words and short phrases. Longer text is translated by the experimental machine translation below, if it is available.</p></div> :
              <div className="tr-output-empty"><p className="tr-empty-title">No stored match</p><p className="tr-empty-text">Try a single word, check spelling, or search the dictionary.</p><div className="tr-empty-links"><Link className="tr-link" href={translateHref(query, reverseDirection(direction))}>Reverse lookup →</Link><Link className="tr-link" href={`/zomidictionary?q=${encodeURIComponent(query)}&dir=${direction}`}>Search dictionary →</Link></div></div> :
              <p className="tr-output-placeholder">{text.trim() ? "Select Translate to look up this text." : "Your translation will appear here."}</p>}
            {(showLookup || longLookup) && <ExperimentalTranslation query={longLookup && localLong ? localLong.text : query} direction={longLookup && localLong ? localLong.direction : direction} />}
          </section>
        </div>
        <div className="tr-soon-row" role="group" aria-label="Planned features">
          {SOON.map((item) => (
            <button key={item.id} type="button" className="tr-soon" aria-disabled="true" onClick={() => setSoonNote(item.message)}>
              <span className="tr-soon-icon"><SoonIcon path={item.path} /></span>
              <span className="tr-soon-label">{item.label}</span>
              <span className="tr-soon-badge">Soon</span>
            </button>
          ))}
        </div>
        <p className="tr-soon-note" role="status">{soonNote}</p>
        </form>

        {definitions.length > 0 && (
          <section className="tr-defs" aria-labelledby="tr-defs-title">
            <h2 id="tr-defs-title" className="tr-defs-title">Definitions of <strong lang={shown.source.code}>{query}</strong></h2>
            <p className="tr-defs-from">From the Siamsil dictionary. Each entry keeps its source and review status.</p>
            {definitions.map((group) => (
              <div className="tr-defs-group" key={group.heading}>
                <h3 className="tr-defs-pos">{group.heading}</h3>
                <ol className="tr-defs-list">
                  {group.items.map((match, index) => {
                    const sides = orientPair(match, direction);
                    return (
                      <li key={`${match.id ?? index}-${sides.target}`} className="tr-def">
                        <p className="tr-def-target" lang={shown.target.code}>{sides.target}</p>
                        {sides.source.trim().toLowerCase() !== query.trim().toLowerCase() && <p className="tr-def-source" lang={shown.source.code}>{sides.source}</p>}
                        <div className="tr-def-meta"><MatchBadges match={match} />{match.domain ? <span className="tr-reference">{match.domain}</span> : null}{match.reference ? <span className="tr-reference">{match.reference}</span> : null}</div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))}
            <Link className="tr-link tr-defs-more" href={`/zomidictionary?q=${encodeURIComponent(query)}&dir=${direction}`}>Open in the dictionary →</Link>
          </section>
        )}

        <details className="tr-notice tr-notice-details">
          <summary><IconInfo /> About these results</summary>
          <p>
            Stored matches retain their source and review status. Corpus examples are machine-translated; unreviewed matches are not verified. Bible matches are published text. Experimental generation is opt-in and shown separately. <Link href="/resources">Source information →</Link>
          </p>
        </details>

        <div className="tr-workbench-starters">
          <div className="word-section-label">{selected === "ctd-en" ? "Try English → Zomi" : "Try"}</div>
          <div className="tr-suggestions">
            {EXAMPLES.map((item) => <button key={item} type="button" className="tr-suggestion" disabled={pending} onClick={() => { setSelected("en-ctd"); setText(item); submit(item, "en-ctd"); }}>{item}</button>)}
          </div>
          {recent.length > 0 && <>
            <div className="word-section-label">Recent</div>
            <div className="tr-suggestions">{recent.map((item) => <button key={item} type="button" className="tr-suggestion tr-suggestion-recent" title={item.length > 28 ? item : undefined} disabled={pending} onClick={() => { setText(item); submit(item); }}>{item}</button>)}</div>
          </>}
        </div>

        {alternates.length > 0 && (
          <section aria-label="Other matches">
            <div className="word-section-label">Other matches ({alternates.length})</div>
            <ul className="tr-alt-list">
              {shownAlternates.map((match, index) => {
                const sides = orientPair(match, direction);
                return (
                <li key={`${match.source}-${match.id ?? index}`} className="tr-alt">
                  <div className="tr-alt-chips">
                    <MatchBadges match={match} />
                  </div>
                  <p className="tr-alt-en" lang={shown.source.code}>{sides.source}</p>
                  <p className="tr-alt-zomi" lang={shown.target.code}>{sides.target}</p>
                  {match.label && match.source === "bible" && <p className="tr-reference">{match.label}</p>}
                  {match.reference && <p className="tr-reference">{match.reference}</p>}
                </li>
                );
              })}
            </ul>
            {alternates.length > VISIBLE_ALTERNATES && (
              <button type="button" className="tr-more" onClick={() => setShowAll((value) => !value)}>
                {showAll ? "Show fewer" : `Show ${alternates.length - VISIBLE_ALTERNATES} more`}
              </button>
            )}
          </section>
        )}

      </div>
      <div className="screen-pad" />
    </div>
  );
}
