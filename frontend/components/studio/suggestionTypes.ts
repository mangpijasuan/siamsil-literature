/** Shapes of the owner API's reader-suggestion read routes (SR-2). Every text field is a stranger's and is rendered as plain text only. */
export type SuggestionItem = {
  id: string; created_at: string; origin: string; kind: "good" | "edit"; direction: "en-ctd" | "ctd-en";
  system: string | null; system_version: string | null; source_text: string; output_text: string; proposed_text: string | null;
  review_status: "pending" | "accepted" | "rejected" | "deferred"; excluded_from_training: boolean; row_version: number;
  decided_at: string | null; decision_reason_code: string | null; decision_note: string | null; same_source: number; crowded: boolean;
};
export type SuggestionPage = { items: SuggestionItem[]; counts: Record<string, number> };
export type OtherProposal = { id: string; created_at: string; kind: string; review_status: string; system: string | null; proposed_text: string | null };
export type HistoryLine = { action: string; from_status: string; to_status: string; reason_code: string | null; note: string | null; row_version_before: number; actor_code: string; created_at: string };
export type SuggestionDetail = { item: SuggestionItem; others: OtherProposal[]; history: HistoryLine[] };
export type StoredMatch = { source: string; label: string | null; english: string | null; zomi: string | null; reference: string | null; verified: boolean };
export type SuggestionSummary = {
  note: string; by_system: Array<{ system: string | null; good: number; edit: number }>; good_total: number; edit_total: number;
  waiting: number; oldest_waiting: string | null;
};

/** The language of each text, so the browser picks the right font and a screen reader the right voice. */
export function languages(direction: SuggestionItem["direction"]): { source: string; output: string } {
  return direction === "en-ctd" ? { source: "en", output: "ctd" } : { source: "ctd", output: "en" };
}

/** Groups items that share a source text, keeping the order of first appearance (newest first). */
export function groupBySource(items: SuggestionItem[]): Array<{ key: string; items: SuggestionItem[] }> {
  const groups = new Map<string, SuggestionItem[]>();
  for (const item of items) {
    const key = `${item.direction}\u0000${item.source_text}`;
    const list = groups.get(key);
    if (list) list.push(item); else groups.set(key, [item]);
  }
  return [...groups].map(([key, list]) => ({ key, items: list }));
}

export const STATUS_LABEL: Record<string, string> = { pending: "Pending", accepted: "Accepted", rejected: "Rejected", deferred: "Deferred" };
export const STATUS_ICON: Record<string, string> = { pending: "○", accepted: "✓", rejected: "✕", deferred: "⏸" };
