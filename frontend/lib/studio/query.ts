const FILTERS = ["status", "review_status", "usage_tier", "source_id", "entry_type", "part_of_speech", "domain", "approval_currency"];

/** Filters, limit and cursor from a URL; anything else (including text) is refused, never echoed. */
export function listParams(url: string): { filters: Record<string, string>; limit?: number; cursor?: string } | null {
  const params = new URL(url).searchParams;
  const filters: Record<string, string> = {};
  let limit: number | undefined;
  let cursor: string | undefined;
  for (const [name, value] of params) {
    if (FILTERS.includes(name)) filters[name] = value;
    else if (name === "limit" && /^[0-9]{1,3}$/.test(value)) limit = Number(value);
    else if (name === "cursor" && value.length <= 600) cursor = value;
    else return null;
  }
  return { filters, limit, cursor };
}

export const SUGGESTION_STATUSES = ["pending", "accepted", "rejected", "deferred"];

/** Reader-suggestion filters from a URL: fixed names with checked values; anything else (including text) is refused, never echoed. */
export function suggestionParams(url: string): { filters: { review_status?: string; kind?: string; system?: string; before?: string }; limit?: number } | null {
  const filters: { review_status?: string; kind?: string; system?: string; before?: string } = {};
  let limit: number | undefined;
  for (const [name, value] of new URL(url).searchParams) {
    if (name === "review_status" && SUGGESTION_STATUSES.includes(value)) filters.review_status = value;
    else if (name === "kind" && (value === "good" || value === "edit")) filters.kind = value;
    else if (name === "system" && value.length >= 1 && value.length <= 200) filters.system = value;
    else if (name === "before" && /^[0-9T:.+\-Z]{10,40}$/.test(value)) filters.before = value;
    else if (name === "limit" && /^[0-9]{1,3}$/.test(value)) limit = Number(value);
    else return null;
  }
  return { filters, limit };
}

export type SuggestionFilters = { review_status?: string; kind?: string; system?: string; before?: string };
export const SUGGESTION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Reader-suggestion list filters: a fixed set of names, each checked, so no reader text can ride in a URL. */
export function suggestionQuery(filters: SuggestionFilters, limit: number | undefined, allowed: Array<keyof SuggestionFilters>): string {
  const params = new URLSearchParams();
  for (const name of allowed) {
    const value = filters[name];
    if (!value) continue;
    if (name === "review_status" && !SUGGESTION_STATUSES.includes(value)) throw new RangeError("filter");
    if (name === "kind" && value !== "good" && value !== "edit") throw new RangeError("filter");
    if (name === "system" && value.length > 200) throw new RangeError("filter");
    if (name === "before" && !/^[0-9T:.+\-Z]{10,40}$/.test(value)) throw new RangeError("filter");
    params.set(name, value);
  }
  if (limit !== undefined) params.set("limit", String(Math.min(Math.max(Math.trunc(limit), 1), 100)));
  const text = params.toString();
  return text ? `?${text}` : "";
}

