// Application appearance: Standard Light or Dark. Browser-local and non-sensitive.
// The chosen mode is stored under APPEARANCE_KEY; the mode actually shown ("light" or "dark") is written to
// <html data-app-theme> before first paint by APPEARANCE_BOOT_SCRIPT, and kept in step by AppearanceSelect.

export type Appearance = "light" | "dark";
export type ResolvedAppearance = "light" | "dark";

export const APPEARANCES: readonly Appearance[] = ["light", "dark"];
export const DEFAULT_APPEARANCE: Appearance = "light";
export const APPEARANCE_KEY = "siamsil.theme";
export const LEGACY_APPEARANCE_KEY = "siamsil-app-theme";
export const APPEARANCE_EVENT = "siamsil:appearance";

/** Accept anything stored (it may be stale or edited) and return a valid mode. */
export function normalizeAppearance(value: unknown): Appearance {
  return APPEARANCES.includes(value as Appearance) ? (value as Appearance) : DEFAULT_APPEARANCE;
}

/** Pages that open in dark for a visitor who has not chosen a mode. An explicit choice always wins. */
export const DARK_DEFAULT_PATHS: readonly string[] = ["/"];

export function defaultAppearanceFor(pathname: string | null | undefined): Appearance {
  const raw = pathname ?? "";
  const path = raw.replace(/\/+$/, "") || (raw.startsWith("/") ? "/" : ""); // "/" is the home page; "" is no page at all
  return DARK_DEFAULT_PATHS.includes(path) ? "dark" : DEFAULT_APPEARANCE;
}

/** Preserve explicit legacy choices; retired System falls back to Standard Light. With no choice at all, the page's own default applies. */
export function readAppearance(storage: Pick<Storage, "getItem">, pathname?: string | null): Appearance {
  const stored = storage.getItem(APPEARANCE_KEY) ?? storage.getItem(LEGACY_APPEARANCE_KEY);
  return stored === null ? defaultAppearanceFor(pathname) : normalizeAppearance(stored);
}

/**
 * Inline script run while the page is parsed, so the saved mode applies before first paint (no flash of the wrong look).
 * It only reads localStorage and the path, and sets an attribute and color-scheme on <html>. Static text; no user input.
 * The route default is never written to storage, so it stays a default and not a choice.
 */
export const APPEARANCE_BOOT_SCRIPT = `(function(){try{var p="";try{p=window.location.pathname||""}catch(e){}var m=${JSON.stringify(DARK_DEFAULT_PATHS)}.indexOf(p.replace(/[/]+$/,"")||(p.charAt(0)==="/"?"/":""))>=0?"dark":"light";try{var s=localStorage.getItem(${JSON.stringify(APPEARANCE_KEY)});if(s===null){s=localStorage.getItem(${JSON.stringify(LEGACY_APPEARANCE_KEY)});if(s!==null){m=s==="dark"?"dark":"light";localStorage.setItem(${JSON.stringify(APPEARANCE_KEY)},m)}}else{m=s==="dark"?"dark":"light"}}catch(e){}
var h=document.documentElement;h.setAttribute("data-app-theme",m);h.style.colorScheme=m;}catch(e){}})();`;
