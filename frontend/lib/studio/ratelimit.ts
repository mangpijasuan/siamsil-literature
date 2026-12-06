/**
 * Rate limits for the owner Studio (design section 19.6, item 7): a copied session cookie must not be able to scrape the
 * review data quickly or hammer the write path, and the public sign-in routes must not be a way to evict the owner's
 * pending sign-in or to make this server call the identity provider in a loop. In process, like the sessions (D11): a
 * second server instance would count separately. Pure and clock-injected, so `node --test` covers it.
 */
export type Bucket = "read" | "search" | "write" | "signin";

/** Requests allowed per window. Reads are generous (a page of senses is one call); decisions and edits are deliberately slow. */
export const LIMITS: Record<Bucket, { limit: number; windowMs: number }> = {
  read: { limit: 240, windowMs: 60_000 },
  search: { limit: 60, windowMs: 60_000 },
  write: { limit: 30, windowMs: 60_000 },
  signin: { limit: 20, windowMs: 60_000 },
};

export type Verdict = { allowed: true } | { allowed: false; retryAfterSeconds: number };

const MAX_KEYS = 5_000;

export class StudioRateLimiter {
  private counts = new Map<string, { windowStart: number; count: number }>();
  private readonly now: () => number;

  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  /** Count one request for `who` (a session id, or "anonymous" for the sign-in routes). */
  hit(bucket: Bucket, who: string): Verdict {
    const { limit, windowMs } = LIMITS[bucket];
    const now = this.now();
    const key = `${bucket}:${who}`;
    let entry = this.counts.get(key);
    if (!entry || now - entry.windowStart >= windowMs) {
      if (this.counts.size >= MAX_KEYS) this.sweep(now);
      entry = { windowStart: now, count: 0 };
      this.counts.set(key, entry);
    }
    entry.count += 1;
    if (entry.count <= limit) return { allowed: true };
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((entry.windowStart + windowMs - now) / 1000)) };
  }

  private sweep(now: number): void {
    for (const [key, entry] of this.counts) {
      const bucket = key.slice(0, key.indexOf(":")) as Bucket;
      if (now - entry.windowStart >= LIMITS[bucket].windowMs) this.counts.delete(key);
    }
    // Still full of live windows: drop the oldest, so the table can never grow without bound.
    while (this.counts.size >= MAX_KEYS) this.counts.delete(this.counts.keys().next().value!);
  }
}

/** Which bucket an owner API call counts against. */
export function bucketFor(kind: string): Bucket {
  if (kind === "decision" || kind === "sense_edit" || kind === "entry_edit") return "write";
  if (kind === "search") return "search";
  return "read";
}
