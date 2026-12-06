import "server-only";

import { studioConfig } from "./config";
import { StudioRateLimiter } from "./ratelimit";
import { MemorySessionStore, type SessionStore } from "./session";

const KEY = Symbol.for("siamsil.studio.sessionStore");

/** One store per server process. Kept on globalThis so development hot reloads do not sign the owner out. */
const LIMITER_KEY = Symbol.for("siamsil.studio.rateLimiter");

/** One limiter per server process, kept on globalThis like the store. */
export function studioLimiter(): StudioRateLimiter {
  const holder = globalThis as unknown as Record<symbol, StudioRateLimiter | undefined>;
  holder[LIMITER_KEY] ??= new StudioRateLimiter();
  return holder[LIMITER_KEY]!;
}

export function sessionStore(): SessionStore {
  const holder = globalThis as unknown as Record<symbol, SessionStore | undefined>;
  holder[KEY] ??= new MemorySessionStore(() => studioConfig().idleMs, () => studioConfig().absoluteMs);
  return holder[KEY]!;
}
