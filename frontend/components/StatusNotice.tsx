"use client";

import { useEffect, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { Problem, ProblemKind } from "@/lib/problems";

export type NoticeTone = ProblemKind | "empty" | "info";

type Props = {
  /** A failure from lib/problems; supplies tone, title, message and whether to offer Try again. */
  problem?: Problem | null;
  tone?: NoticeTone;
  title?: string;
  children?: ReactNode;
  /** Extra actions (links or buttons) shown next to Try again. */
  actions?: ReactNode;
  /** Custom retry; without it, Try again re-renders the page (router.refresh), which re-runs server data loading. */
  onRetry?: () => void;
  retryLabel?: string;
  /** Smaller notice for use inside a panel or a column. */
  compact?: boolean;
  /** Heading element for the title (defaults to paragraph for inline notices; pass 'h1' on standalone 404 pages). */
  headingLevel?: "h1" | "h2" | "p";
  className?: string;
};

const ICON_PATHS: Record<NoticeTone, ReactNode> = {
  offline: <><path d="M2 8.8a15 15 0 0 1 4.2-2.6" /><path d="M10.7 5.1A15 15 0 0 1 22 8.8" /><path d="M5 12.5a10 10 0 0 1 5.2-2.4" /><path d="M14.3 10.4A10 10 0 0 1 19 12.5" /><path d="M8.5 16a5 5 0 0 1 7 0" /><circle cx="12" cy="19.5" r=".8" /><path d="m3 3 18 18" /></>,
  slow: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  busy: <><path d="M7 3h10" /><path d="M7 21h10" /><path d="M8 3c0 5 8 5 8 9s-8 4-8 9" /><path d="M16 3c0 5-8 5-8 9s8 4 8 9" /></>,
  unavailable: <><ellipse cx="12" cy="5.5" rx="7.5" ry="2.5" /><path d="M4.5 5.5v6c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5v-6" /><path d="M4.5 11.5v6c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5v-6" /></>,
  error: <><path d="M12 3.5 2.8 19.5h18.4Z" /><path d="M12 10v4" /><circle cx="12" cy="17" r=".8" /></>,
  empty: <><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.4-4.4" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5" /><circle cx="12" cy="8" r=".8" /></>,
};

/** One look for every error, empty and unavailable state: an icon, a short title, one sentence, and what to do next. */
export default function StatusNotice({ problem, tone, title, children, actions, onRetry, retryLabel = "Try again", compact = false, headingLevel = "p", className }: Props) {
  const router = useRouter();
  const [retrying, startRetry] = useTransition();
  const kind: NoticeTone = tone ?? problem?.kind ?? "info";
  const heading = title ?? problem?.title;
  const body = children ?? problem?.message;
  const canRetry = Boolean(onRetry) || Boolean(problem?.retry);
  const isFailure = kind !== "empty" && kind !== "info";
  const Heading = headingLevel;

  const retry = () => {
    if (onRetry) onRetry();
    else startRetry(() => router.refresh());
  };

  // Offline: try again by itself as soon as the connection comes back.
  useEffect(() => {
    if (kind !== "offline" || !canRetry) return;
    const back = () => retry();
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, canRetry]);

  return (
    <div className={`status-notice status-notice-${kind}${compact ? " status-notice-compact" : ""}${className ? ` ${className}` : ""}`} role={isFailure ? "alert" : "status"}>
      <span className="status-notice-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{ICON_PATHS[kind]}</svg>
      </span>
      <div className="status-notice-body">
        {heading ? <Heading className="status-notice-title">{heading}</Heading> : null}
        {body ? <div className="status-notice-message">{body}</div> : null}
        {kind === "offline" && canRetry ? <p className="status-notice-hint">Siamsil will try again when you&apos;re back online.</p> : null}
        {canRetry || actions ? (
          <div className="status-notice-actions">
            {canRetry ? (
              <button type="button" className="status-notice-retry" onClick={retry} disabled={retrying} aria-busy={retrying}>
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={retrying ? "status-notice-spin" : undefined}><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></svg>
                {retrying ? "Trying again…" : retryLabel}
              </button>
            ) : null}
            {actions}
          </div>
        ) : null}
      </div>
    </div>
  );
}
