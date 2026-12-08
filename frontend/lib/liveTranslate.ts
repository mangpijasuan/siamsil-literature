import type { Direction } from "./translate.ts";

export type LiveDraft = { text: string; direction: Direction };

/** An asynchronous result may appear only for the exact current input and direction. */
export function currentLiveDraft(draft: LiveDraft | null, text: string, direction: Direction, enabled: boolean, composing: boolean): LiveDraft | null {
  if (!enabled || composing || !draft || !text.trim()) return null;
  return draft.text === text.trim() && draft.direction === direction ? draft : null;
}
