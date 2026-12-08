"use client";

import { useEffect, useRef, useState } from "react";
import { useSavedTranslations } from "@/lib/localData";
import { savedTranslationId } from "@/lib/workspace";
import { ApiError, type ExperimentalTranslation as Result, translateExperimental } from "@/lib/api";
import TranslateFeedback from "@/components/TranslateFeedback";
import { modelLabel, useMtSettings } from "@/lib/mtSettings";
import { type Direction, languages, splitSentences } from "@/lib/translate";

const LANG_ATTR = { en: "en", ctd: "ctd" } as const;

function IconCopy() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}
function IconShare() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7" /><polyline points="16 6 12 2 8 6" /><line x1="12" y1="2" x2="12" y2="15" />
    </svg>
  );
}
function IconBookmark({ filled }: { filled?: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
    </svg>
  );
}

/** A model version may be a build timestamp; show only its date. */
function shortVersion(version: string): string {
  return /^\d{4}-\d{2}-\d{2}T/.test(version) ? version.slice(0, 10) : version;
}

/** Opt-in machine translation, shown apart from Siamsil's stored translations and always labelled experimental. */
const AUTO_KEY = "siamsil.mt.auto";

function readAuto(): boolean | null {
  try {
    const value = window.localStorage.getItem(AUTO_KEY);
    return value === null ? null : value === "1";
  } catch {
    return null;
  }
}

export default function ExperimentalTranslation({ query, direction }: { query: string; direction: Direction }) {
  const [autoChoice, setAutoChoice] = useState<boolean | null>(() => (typeof window === "undefined" ? null : readAuto()));
  const autoStarted = useRef<string | null>(null);
  const { status, system, systems } = useMtSettings();
  const [canShare, setCanShare] = useState(false);
  const [answer, setAnswer] = useState<{ key: string; result?: Result; error?: string } | null>(null);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const nextRequest = useRef(0);
  const activeRequest = useRef<AbortController | null>(null);
  const [copied, setCopied] = useState(false);
  const { isSaved, toggle } = useSavedTranslations();
  const shown = languages(direction);
  const key = `${direction}\n${query}\n${system ?? ""}`;
  const current = answer?.key === key ? answer : null;
  const loading = pendingKey === key;
  const hosted = status?.system === "OpenAI";

  useEffect(() => () => { nextRequest.current += 1; activeRequest.current?.abort(); activeRequest.current = null; }, [key]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function"));
    return () => cancelAnimationFrame(frame);
  }, []);

  // Local models generate automatically by default. A hosted provider receives the text, so it
  // generates automatically only after the person turns that on (kept on this device only).
  const auto = status?.available ? (autoChoice ?? !hosted) : false;
  useEffect(() => {
    if (!auto || !status?.available || !query.trim() || !system || autoStarted.current === key) return;
    const timer = setTimeout(() => { autoStarted.current = key; void generate(); }, 0);
    return () => clearTimeout(timer);
    // generate reads the latest props through key; only the request key should retrigger it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, status?.available, key]);

  if (!status?.available) return null;

  function setAuto(value: boolean) {
    setAutoChoice(value);
    try {
      window.localStorage.setItem(AUTO_KEY, value ? "1" : "0");
    } catch {
      /* storage may be blocked */
    }
  }

  async function generate() {
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    const request = ++nextRequest.current;
    const parts = splitSentences(query);
    const done: Result[] = [];
    setAnswer(null);
    setPendingKey(key);
    setProgress(parts.length > 1 ? { done: 0, total: parts.length } : null);
    try {
      let next = 0;
      const results: Result[] = new Array(parts.length);
      const worker = async () => {
        while (next < parts.length) {
          const index = next++;
          results[index] = await translateExperimental(parts[index], direction, system ?? undefined, controller.signal);
          if (request !== nextRequest.current) return;
          done.push(results[index]);
          setProgress(parts.length > 1 ? { done: done.length, total: parts.length } : null);
        }
      };
      await Promise.all(Array.from({ length: Math.min(3, parts.length) }, worker));
      if (request !== nextRequest.current) return;
      setAnswer({ key, result: { ...results[0], translation: results.map((item) => item.translation).join(" ") } });
    } catch (reason: unknown) {
      controller.abort();
      if (request !== nextRequest.current) return;
      const timedOut = reason instanceof ApiError && reason.code === "request_timeout";
      const base = timedOut
        ? "The translation took too long."
        : reason instanceof ApiError ? reason.message : "Machine translation is not available right now.";
      const partial = done.length > 0 && parts.length > 1
        ? ` ${done.length} of ${parts.length} sentences were translated; try again to retry, or translate fewer sentences at a time.`
        : timedOut ? " Try a shorter text, or translate a sentence at a time." : "";
      setAnswer({ key, error: base + partial });
    } finally {
      if (request === nextRequest.current) {
        activeRequest.current = null;
        setPendingKey(null);
        setProgress(null);
      }
    }
  }

  function savedId(result: Result) {
    return savedTranslationId(direction, result.system, query, result.translation);
  }

  async function copyResult(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard may be blocked */
    }
  }

  function saveResult(result: Result) {
    toggle({ id: savedId(result), source: query, target: result.translation, direction, system: result.system, version: result.system_version, at: Date.now() });
  }

  const showGenerate = !loading && (!!current?.error || (!auto && !current));

  async function shareResult(value: string) {
    try {
      await navigator.share({ text: value });
    } catch {
      /* closed without sharing */
    }
  }

  return (
    <section className="tr-exp" id="tr-experimental" aria-label="Machine translation (experimental)">
      {(loading || current) && (
        <div className={`tr-exp-card${loading ? " is-pending" : ""}`} aria-busy={loading}>
          <div className="tr-exp-top">
            <p className="tr-exp-lang" lang="en">{shown.target.name}</p>
            {current?.result && (
              <button
                type="button"
                className={`tr-icon-action tr-exp-save${isSaved(savedId(current.result)) ? " saved" : ""}`}
                aria-pressed={isSaved(savedId(current.result))}
                aria-label={isSaved(savedId(current.result)) ? "Saved on this device. Select to remove" : "Save this translation on this device"}
                title="Saved on this device only, marked experimental and unreviewed"
                onClick={() => saveResult(current.result!)}
              >
                <IconBookmark filled={isSaved(savedId(current.result))} />
              </button>
            )}
          </div>
          {loading && <p className="tr-exp-loading" role="status">{progress ? `Translating… ${progress.done} of ${progress.total} sentences done` : "Translating…"}</p>}
          {current?.error && <p className="tr-exp-error" role="alert">{current.error}</p>}
          {current?.result && (
            <>
              <p className="font-playfair tr-exp-text" lang={LANG_ATTR[shown.target.code]}>{current.result.translation}</p>
              <div className="tr-exp-actions">
                <TranslateFeedback
                  sourceText={query} output={current.result.translation} direction={direction}
                  targetName={shown.target.name} targetLang={LANG_ATTR[shown.target.code]}
                  system={current.result.system} systemVersion={current.result.system_version}
                />
                <button type="button" className="tr-icon-action" aria-label={copied ? "Copied" : `Copy ${shown.target.name} translation`} title={copied ? "Copied" : "Copy"} onClick={() => copyResult(current.result!.translation)}>
                  <IconCopy />
                </button>
                {canShare && (
                  <button type="button" className="tr-icon-action" aria-label="Share this translation" title="Share" onClick={() => void shareResult(current.result!.translation)}>
                    <IconShare />
                  </button>
                )}
              </div>
              <p className="tr-exp-copied" role="status">{copied ? "Copied" : ""}</p>
              <p className="tr-exp-meta">
                <span className="tr-chip tr-chip-experimental">Experimental</span>
                <span className="tr-chip tr-chip-unverified">Unreviewed</span>
                <span className="tr-exp-model">Model: {modelLabel(current.result.system)} · {shortVersion(current.result.system_version)}</span>
              </p>
              <details className="tr-exp-about">
                <summary>About this translation</summary>
                <p className="tr-exp-note">{current.result.note}</p>
              </details>
            </>
          )}
        </div>
      )}
      {showGenerate && (
        <button
          type="button"
          className="tr-exp-switch"
          disabled={!query.trim()}
          aria-describedby={hosted ? "tr-exp-provider-note" : undefined}
          onClick={generate}
        >
          {current?.error ? "Try again (experimental)" : "Generate translation (experimental)"}
        </button>
      )}
      {hosted && !auto && <p className="tr-exp-note" id="tr-exp-provider-note">{status.note}</p>}
      <details className="tr-exp-options">
        <summary>Options</summary>
        <label className="tr-exp-auto">
          <input type="checkbox" checked={auto} onChange={(event) => setAuto(event.target.checked)} />
          <span>Generate automatically when I translate{hosted ? " (sends the text to the hosted provider)" : ""}</span>
        </label>
        {hosted && auto && <p className="tr-exp-note" id="tr-exp-provider-note">{status.note}</p>}
        {systems.length > 1 && <p className="tr-exp-note">Model: {system ? modelLabel(system) : "default"}. Change it in the box above the translation.</p>}
        {current?.result && (
          <button type="button" className="tr-exp-switch" disabled={loading || !query.trim()} onClick={generate}>Regenerate (experimental)</button>
        )}
      </details>
    </section>
  );
}
