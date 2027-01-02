"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { TranslateMatch } from "@/lib/api";
import { suggestZomiWords } from "@/lib/api";
import { useWordCompletions } from "@/lib/useWordCompletions";
import { completeTrailingWord, completionPrefix, usefulCompletions } from "@/lib/wordComplete";
import { pushHistory, useRecentSearches, useSavedTranslations } from "@/lib/localData";
import { modelLabel, useMtSettings } from "@/lib/mtSettings";
import { IconSettings, IconSwap } from "@/components/Icons";
import ExperimentalTranslation from "@/components/ExperimentalTranslation";
import SpellingSuggestions from "@/components/SpellingSuggestions";
import StatusNotice from "@/components/StatusNotice";
import type { Problem } from "@/lib/problems";
import { currentLiveDraft } from "@/lib/liveTranslate";
import styles from "./TranslateClient.module.css";
import {
  type Direction,
  isCurrentLookup,
  definitionGroups,
  detectDirection,
  isLongText,
  looksEnglish,
  lookupWords,
  languageOptions,
  languages,
  matchProvenance,
  orientPair,
  reverseDirection,
  selectLanguage,
  swapState,
  translateHref,
  translationOf,
} from "@/lib/translate";

const MAX_LENGTH = 500;
const AUTO_KEY = "siamsil.mt.auto";
const HOSTED_AUTO_KEY = "siamsil.mt.auto.hosted";
function readAutoChoice(key: string): boolean | null {
  try { const value = window.localStorage.getItem(key); return value === null ? null : value === "1"; }
  catch { return null; }
}
// "Detect language" stays as the reader left it while they move around the site (each lookup is a new page render).
let rememberedDetect = true;
const VISIBLE_ALTERNATES = 5;
const HOSTED_NOTE = "When you pause, your text is sent to Siamsil and the hosted provider.";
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
  error: Problem | null;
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
  // "Detect language" is the default source. It only decides when the text is clearly English; otherwise the chosen direction stands.
  const [detect, setDetectState] = useState(rememberedDetect);
  const setDetect = (value: boolean) => { rememberedDetect = value; setDetectState(value); };
  // Shown on the tab once the looked-up text is clearly English; derived, so it survives the page render of each lookup.
  const detected: "English" | null = detect && query && looksEnglish(query) ? "English" : null;
  const [panel, setPanel] = useState<"history" | "saved" | "settings" | null>(null);
  const mt = useMtSettings();
  const saved = useSavedTranslations();
  const [pending, startTransition] = useTransition();
  const [autoChoice, setAutoChoice] = useState<boolean | null>(() => typeof window === "undefined" ? null : readAutoChoice(AUTO_KEY));
  const [hostedChoice, setHostedChoice] = useState<boolean | null>(() => typeof window === "undefined" ? null : readAutoChoice(HOSTED_AUTO_KEY));
  const hosted = mt.status?.system === "OpenAI";
  const autoWhileTyping = hosted ? hostedChoice === true : autoChoice ?? true;
  const automaticAvailable = autoWhileTyping && !!mt.status?.available && !!mt.system;
  function setAutoWhileTyping(value: boolean) {
    if (hosted) setHostedChoice(value); else setAutoChoice(value);
    try { window.localStorage.setItem(hosted ? HOSTED_AUTO_KEY : AUTO_KEY, value ? "1" : "0"); } catch { /* setting lasts for this visit */ }
  }
  const [composing, setComposing] = useState(false);
  const [autoDraft, setAutoDraft] = useState<{ text: string; direction: Direction } | null>(null);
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
    if (!automaticAvailable || composing || pending || !text.trim() || text.length > MAX_LENGTH) return;
    const value = text.trim();
    const nextDirection = detect ? detectDirection(value, selected).direction : selected;
    const timer = window.setTimeout(() => setAutoDraft({ text: value, direction: nextDirection }), 800);
    return () => window.clearTimeout(timer);
  }, [automaticAvailable, composing, pending, text, selected, detect]);

  useEffect(() => {
    if (query) pushHistory("translate", query);
    // An older link that carried long text in the address: drop it from the visible URL.
    if (query && isLongText(query)) window.history.replaceState(null, "", translateHref("", direction));
  }, [query, direction]);

  const currentLookup = isCurrentLookup(text, selected, query, direction);
  const showLookup = currentLookup && !pending;
  const longLookup = !!localLong && text.trim() === localLong.text && selected === localLong.direction;
  const activeDraft = currentLiveDraft(autoDraft, text, detect ? detectDirection(text.trim(), selected).direction : selected, automaticAvailable, composing);
  const showAuto = !!activeDraft && !!mt.status?.available && !showLookup && !longLookup && !pending;
  const primary = showLookup ? translationOf(initialResults, query, direction) : null;
  const shown = languages(direction);
  const chosen = languages(selected);
  const primarySides = primary ? orientPair(primary, direction) : null;
  const definitions = showLookup && !isLongText(query) ? definitionGroups(initialResults) : [];
  const defined = new Set(definitions.flatMap((group) => group.items));
  // Dictionary entries shown in the Definitions card are not repeated under "Other matches".
  const alternates = showLookup ? initialResults.filter((match) => match !== primary && !defined.has(match)) : [];
  const shownAlternates = showAll ? alternates : alternates.slice(0, VISIBLE_ALTERNATES);

  function submit(next: string, requested: Direction = selected) {
    if (pending || next.length > MAX_LENGTH) return;
    let nextDirection = requested;
    if (detect && next.trim()) {
      nextDirection = detectDirection(next, requested).direction;
      if (nextDirection !== selected) setSelected(nextDirection);
    }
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
    setDetect(false);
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

  const mtUnavailable = mt.loaded && !mt.status?.available;
  // Without the model there is only the stored lookup, so a sentence can be offered word by word.
  const missing = mtUnavailable ? (longLookup && localLong ? localLong : showLookup && !primary && !error ? { text: query, direction } : null) : null;
  const missingWords = missing ? lookupWords(missing.text) : [];
  const hasAside = definitions.length > 0 || alternates.length > 0;
  const swapDisabled = pending || reverseDirection(selected) === selected;

  const languageSide = (side: "source" | "target") => (
    <div className="tr-gbar-side" role="group" aria-label={side === "source" ? "Translate from" : "Translate to"}>
      {side === "source" && (
        <button type="button" className="tr-gtab" aria-pressed={detect} disabled={pending} onClick={() => setDetect(true)}>
          {detect && detected ? `${detected} · detected` : "Detect language"}
        </button>
      )}
      {languageOptions(side).map((lang) => (
        <button
          key={lang.code}
          type="button"
          className="tr-gtab"
          aria-pressed={side === "target" ? chosen.target.code === lang.code : !detect && chosen.source.code === lang.code}
          disabled={pending}
          onClick={() => { if (side === "source") setDetect(false); pickLanguage(side, lang.code); }}
        >
          {lang.name}
        </button>
      ))}
    </div>
  );

  return (
    <div className={`tr-root tr-workbench-page ${styles.page}`}>
      <h1 className="tool-heading">Siamsil Translate</h1>

      <div className="tr-body tr-workbench-body">
       <div className="tr-layout">
        <div className="tr-main">
        <form className="tr-workbench" onSubmit={(event) => { event.preventDefault(); submit(text); }}>
        <div className="tr-gbar" role="group" aria-label="Translation direction">
          {languageSide("source")}
          <button type="button" className="tr-gswap" onClick={swap} aria-label={`Swap languages. Now ${chosen.source.name} to ${chosen.target.name}`} title="Swap languages" disabled={swapDisabled}>
            <IconSwap />
          </button>
          {languageSide("target")}
        </div>
        <div className="tr-language-bar" role="group" aria-label="Translation direction">
          <div className="tr-language-picker">
            <label htmlFor="tr-source-language">Source language</label>
            <select id="tr-source-language" data-testid="source-language" value={chosen.source.code} onChange={event => { setDetect(false); pickLanguage("source", event.target.value); }} disabled={pending}>
              {languageOptions("source").map(lang => <option key={lang.code} value={lang.code}>{lang.pickerName}</option>)}
            </select>
          </div>
          <button type="button" className="tr-swap" onClick={swap} aria-label={`Swap languages. Now ${chosen.source.name} to ${chosen.target.name}`} title="Swap languages" disabled={swapDisabled}>
            <IconSwap />
          </button>
          <div className="tr-language-picker">
            <label htmlFor="tr-target-language">Target language</label>
            <select id="tr-target-language" data-testid="target-language" value={chosen.target.code} onChange={event => pickLanguage("target", event.target.value)} disabled={pending}>
              {languageOptions("target").map(lang => <option key={lang.code} value={lang.code}>{lang.pickerName}</option>)}
            </select>
          </div>
        </div>
        <div className="tr-workbench-panels">
          <section className="tr-source-panel" aria-label={`${chosen.source.name} source text`}>
          {text && (
            <button type="button" className={styles.clear} onClick={() => { setText(""); submit(""); inputRef.current?.focus(); }} aria-label="Clear text and translation" title="Clear" disabled={pending}>
              <IconClose />
            </button>
          )}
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
            onCompositionStart={() => setComposing(true)}
            onCompositionEnd={() => setComposing(false)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                if (text.trim() && !pending) submit(text);
              }
            }}
            placeholder="Enter text"
            aria-label={`${chosen.source.name} text to look up`}
            lang={chosen.source.code}
            spellCheck={!detect && !zomiInput}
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
              <button type="button" className="tr-link" onClick={() => { setDetect(false); setSelected("en-ctd"); }}>Switch to English → Zomi</button>
            </p>
          )}
          {zomiInput && !pending && !looksEnglish(text) && <SpellingSuggestions value={text} onChange={setText} />}
          <div className="tr-input-bar">
            {hosted && <p className={styles.hostedNote}>{autoWhileTyping ? HOSTED_NOTE : "Automatic translation is off. Turn it on in Settings."}</p>}
            <span className="tr-count">{text.length}/{MAX_LENGTH}</span>
            {!automaticAvailable && <button type="submit" className="tr-submit" disabled={!text.trim() || text.length > MAX_LENGTH || pending}>
              {pending ? "Looking up…" : "Translate"}
            </button>}
          </div>
          {text.length > MAX_LENGTH && <p className="tr-workbench-warning" role="status">Shorten the text to {MAX_LENGTH} characters before looking it up.</p>}
          </section>
          <section className="tr-output-panel" aria-label={`${showAuto && activeDraft ? languages(activeDraft.direction).target.name : chosen.target.name} translation output`} aria-live="polite" aria-busy={pending}>
            <div className="tr-panel-label">{showAuto && activeDraft ? languages(activeDraft.direction).target.name : chosen.target.name} · Translation</div>
            {pending ? <p className="tr-output-placeholder" role="status">Looking up {chosen.source.name} → {chosen.target.name}…</p> :
              showLookup && error ? <StatusNotice problem={error} compact /> :
              missing ? <div className={styles.missing}>
                <p className={styles.missingTitle}>{missingWords.length > 1 ? "Sentence translation is not available right now" : "No exact translation found"}</p>
                <p>{missingWords.length > 1 ? "Only words and short phrases already in Siamsil can be translated. You can look up each word in the dictionary:"
                  : initialResults.length > 0 ? "Entries and examples that contain this text are listed on this page." : "Check the spelling, or try the dictionary."}</p>
                {missingWords.length > 0 && <ul className={styles.words}>
                  {missingWords.map((word) => <li key={word}><Link prefetch={false} lang={languages(missing.direction).source.code} href={`/zomidictionary?q=${encodeURIComponent(word)}&dir=${missing.direction}`}>{word}</Link></li>)}
                </ul>}
              </div> :
              primary && primarySides ? <>
                <p className="tr-output-text" lang={shown.target.code}>{primarySides.target}</p>
                <p className="tr-matched-source"><strong>Matched source:</strong> <span lang={shown.source.code}>{primarySides.source}</span></p>
                <div className="tr-output-provenance"><MatchBadges match={primary} />{primary.label && primary.source === "bible" && <span className="tr-match-note">{primary.label}</span>}{primary.reference && <span className="tr-reference">{primary.reference}</span>}</div>
                <div className="tr-output-actions"><button type="button" className="tr-icon-action" aria-label={copied ? "Copied" : `Copy ${shown.target.name}`} title={copied ? "Copied" : "Copy"} onClick={() => copy(primarySides.target)}><IconCopy /></button></div>
              </> : showLookup && !mtUnavailable ? null :
              showLookup ? <p className="tr-output-placeholder">No stored translation for this text. Try a single word, check the spelling, or look in the dictionary.</p> :
              showAuto ? null : <p className="tr-output-placeholder">{text.trim() ? (automaticAvailable ? "Waiting for typing to stop…" : "Select Translate to look up this text.") : mtUnavailable ? "Translates words and short phrases. Sentences are not available right now." : "Your translation will appear here."}</p>}
            {showAuto && activeDraft && <ExperimentalTranslation key={`${activeDraft.direction}:${activeDraft.text}`} query={activeDraft.text} direction={activeDraft.direction} automatic={automaticAvailable} />}
            {(showLookup || longLookup) && primary?.source !== "owner_phrase" && <ExperimentalTranslation query={longLookup && localLong ? localLong.text : query} direction={longLookup && localLong ? localLong.direction : direction} automatic={automaticAvailable} />}
          </section>
        </div>
        </form>

        <div className="tr-hs" role="group" aria-label="Your translations on this device">
          <button type="button" className="tr-pill" aria-expanded={panel === "history"} aria-controls={panel === "history" ? "tr-hs-panel" : undefined} onClick={() => setPanel(panel === "history" ? null : "history")}>
            <span className="tr-pill-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3.5 12a8.5 8.5 0 1 0 2.5-6" /><path d="M3.5 4.5V9H8" /><path d="M12 7.5V12l3 2" /></svg></span>
            <span className="tr-pill-label">History{recent.length > 0 ? ` (${recent.length})` : ""}</span>
          </button>
          <button type="button" className="tr-pill" aria-expanded={panel === "saved"} aria-controls={panel === "saved" ? "tr-hs-panel" : undefined} onClick={() => setPanel(panel === "saved" ? null : "saved")}>
            <span className="tr-pill-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M6 3.5h12a1 1 0 0 1 1 1V21l-7-4.2L5 21V4.5a1 1 0 0 1 1-1Z" /></svg></span>
            <span className="tr-pill-label">Saved{saved.items.length > 0 ? ` (${saved.items.length})` : ""}</span>
          </button>
          {mt.status?.available && (
            <button type="button" className="tr-pill" aria-expanded={panel === "settings"} aria-controls={panel === "settings" ? "tr-settings" : undefined} onClick={() => setPanel(panel === "settings" ? null : "settings")}>
              <span className="tr-pill-icon" aria-hidden="true"><IconSettings /></span>
              <span className="tr-pill-label">Settings</span>
            </button>
          )}
        </div>
        {panel === "settings" && (
          <section className={`tr-hs-panel ${styles.settings}`} id="tr-settings" aria-label="Translation settings">
            <label className={styles.setting}>
              <input type="checkbox" checked={autoWhileTyping} onChange={(event) => setAutoWhileTyping(event.target.checked)} aria-describedby="tr-auto-notice" />
              <span>Translate as you type</span>
            </label>
            <p id="tr-auto-notice">When this is on, your text is sent to Siamsil{hosted ? " and the hosted provider" : ""} each time you pause.</p>
            {mt.systems.length > 0 && (
              <label className={styles.model}>
                <span>Translation model</span>
                <select value={mt.system ?? ""} onChange={(event) => mt.setSystem(event.target.value)} disabled={mt.systems.length < 2}>
                  {mt.systems.map((item) => <option key={item.name} value={item.name}>{modelLabel(item.name)}</option>)}
                </select>
              </label>
            )}
            <p>Experimental translations may contain mistakes.</p>
          </section>
        )}
        {(panel === "history" || panel === "saved") && (
          <section className="tr-hs-panel" id="tr-hs-panel" aria-label={panel === "history" ? "History" : "Saved translations"}>
            {panel === "history" ? (
              recent.length === 0 ? <p className="tr-hs-empty">Nothing yet. Words and phrases you translate are kept on this device only.</p> : (
                <ul className="tr-hs-list">
                  {recent.map((item) => (
                    <li key={item}><button type="button" className="tr-hs-item" disabled={pending} onClick={() => { setText(item); submit(item); setPanel(null); }}><span className="tr-hs-text">{item}</span></button></li>
                  ))}
                </ul>
              )
            ) : (
              saved.items.length === 0 ? <p className="tr-hs-empty">Nothing saved yet. Select the bookmark on a translation to keep it on this device.</p> : (
                <ul className="tr-hs-list">
                  {saved.items.map((item) => {
                    const sides = languages(item.direction);
                    return (
                      <li key={item.id} className="tr-hs-saved">
                        <div>
                          <p className="tr-hs-text" lang={sides.source.code}>{item.source}</p>
                          <p className="tr-hs-text tr-hs-target" lang={sides.target.code}>{item.target}</p>
                          <p className="tr-hs-meta">Experimental · Unreviewed · {modelLabel(item.system)}</p>
                        </div>
                        <button type="button" className="tr-link" onClick={() => saved.toggle(item)} aria-label={`Remove saved translation of ${item.source}`}>Remove</button>
                      </li>
                    );
                  })}
                </ul>
              )
            )}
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
          {recent.length > 0 && <div className="tr-recent-block">
            <div className="word-section-label">Recent</div>
            <div className="tr-suggestions">{recent.map((item) => <button key={item} type="button" className="tr-suggestion tr-suggestion-recent" title={item.length > 28 ? item : undefined} disabled={pending} onClick={() => { setText(item); submit(item); }}>{item}</button>)}</div>
          </div>}
        </div>
        </div>

        {hasAside && (
          <aside className="tr-aside" aria-label="Dictionary matches">
            <h2 className="tr-aside-title">{definitions.length > 0 ? "Dictionary" : "Examples"}</h2>
            {definitions.length > 0 && (
              <section className="tr-defs" aria-labelledby="tr-defs-title">
                <h3 id="tr-defs-title" className="tr-defs-title">{primary ? "Definitions of" : "Entries containing"} <strong lang={shown.source.code}>{query}</strong></h3>
                <p className="tr-defs-from">From the Siamsil dictionary. Each entry keeps its source and review status.</p>
                {definitions.map((group) => (
                  <div className="tr-defs-group" key={group.heading}>
                    <h4 className="tr-defs-pos">{group.heading}</h4>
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
            {alternates.length > 0 && (
              <section className="tr-others" aria-label="Examples and other matches">
                <h3 className="tr-others-title">Examples and other matches ({alternates.length})</h3>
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
            <Link className="tr-link tr-aside-reverse" href={translateHref(query, reverseDirection(direction))}>Reverse lookup →</Link>
          </aside>
        )}
       </div>
      </div>
      <div className="screen-pad" />
    </div>
  );
}
