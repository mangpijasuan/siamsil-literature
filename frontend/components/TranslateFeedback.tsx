"use client";

import { useEffect, useRef, useState } from "react";

import { ApiError, sendTranslationFeedback } from "@/lib/api";
import type { Direction } from "@/lib/translate";

type Sent = "good" | "edit" | null;

function IconThumb() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 10v11H3V10zM7 10l4-8a2 2 0 0 1 2 2v4h6a2 2 0 0 1 2 2.3l-1.4 8A2 2 0 0 1 17.6 20H7" />
    </svg>
  );
}
function IconPencil() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
    </svg>
  );
}

type Props = {
  sourceText: string;
  output: string;
  direction: Direction;
  targetName: string;
  targetLang: string;
  system: string | null;
  systemVersion: string | null;
};

/** "Good" and "Suggest edit" on an experimental translation. Both go to the owner's review queue as user_submitted proposals. */
export default function TranslateFeedback({ sourceText, output, direction, targetName, targetLang, system, systemVersion }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(output);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<Sent>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const identity = `${direction}\n${sourceText}\n${output}\n${system}`;
  const lastIdentity = useRef(identity);

  // A different translation is a different thing to give feedback on.
  useEffect(() => {
    if (lastIdentity.current === identity) return;
    lastIdentity.current = identity;
    const frame = requestAnimationFrame(() => { setEditing(false); setDraft(output); setSent(null); setMessage(null); });
    return () => cancelAnimationFrame(frame);
  }, [identity, output]);

  useEffect(() => { if (editing) field.current?.focus(); }, [editing]);

  async function send(kind: "good" | "edit") {
    if (busy) return;
    const proposed = draft.trim();
    if (kind === "edit" && (!proposed || proposed === output.trim())) {
      setMessage({ kind: "error", text: "Change the text first, then send it." });
      field.current?.focus();
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await sendTranslationFeedback({
        kind, direction, source_text: sourceText, output_text: output,
        ...(kind === "edit" ? { proposed_text: proposed } : {}),
        ...(system ? { system } : {}), ...(systemVersion ? { system_version: systemVersion } : {}),
      });
      setSent(kind);
      setEditing(false);
      setMessage({ kind: "ok", text: kind === "good" ? "Thank you. Marked as good." : "Thank you. Your suggestion was sent for review. It is not published." });
    } catch (reason: unknown) {
      const limited = reason instanceof ApiError && reason.status === 429;
      setMessage({ kind: "error", text: limited ? "Too many suggestions just now. Try again in a minute." : "Feedback could not be sent right now. Your text is still here." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="tr-feedback-buttons">
        <button type="button" className="tr-icon-action" aria-pressed={sent === "good"} disabled={busy || sent === "good"} onClick={() => void send("good")} aria-label={sent === "good" ? "Marked as good" : "Mark this translation as good"} title="Good translation">
          <IconThumb />
        </button>
        <button type="button" className="tr-icon-action" aria-expanded={editing} aria-controls="tr-suggest-edit" onClick={() => { setEditing((open) => !open); setMessage(null); }} aria-label="Suggest an edit" title="Suggest an edit">
          <IconPencil />
        </button>
      </div>
      {editing && (
        // Not a <form>: this sits inside the page's own form, and nested forms are invalid HTML (Send would submit the outer one).
        <div className="tr-suggest" id="tr-suggest-edit" role="group" aria-label={`Suggest an edit to the ${targetName} translation`}>
          <label htmlFor="tr-suggest-text">Your suggested {targetName}</label>
          <textarea id="tr-suggest-text" ref={field} value={draft} lang={targetLang} rows={3} maxLength={2000} onChange={(event) => { setDraft(event.target.value); setMessage(null); }} />
          <p className="tr-suggest-note">
            Sent to the Siamsil review queue with your source text, the direction and the model version. It is a proposal: it is not published, not shown to others and not used to train models. Please do not include personal information.
          </p>
          <div className="tr-suggest-actions">
            <button type="button" className="tr-action" onClick={() => { setEditing(false); setDraft(output); setMessage(null); }} disabled={busy}>Cancel</button>
            <button type="button" className="tr-submit tr-suggest-send" onClick={() => void send("edit")} disabled={busy || !draft.trim() || draft.trim() === output.trim()}>{busy ? "Sending…" : "Send suggestion"}</button>
          </div>
        </div>
      )}
      <p className={`tr-feedback-note${message?.kind === "error" ? " is-error" : ""}`} role={message?.kind === "error" ? "alert" : "status"}>{message?.text ?? ""}</p>
    </>
  );
}
