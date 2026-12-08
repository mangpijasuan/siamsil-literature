import assert from "node:assert/strict";
import { test } from "node:test";

import { APPEARANCE_BOOT_SCRIPT, APPEARANCE_KEY, LEGACY_APPEARANCE_KEY, DEFAULT_APPEARANCE, defaultAppearanceFor, normalizeAppearance, readAppearance } from "./appearance.ts";

test("only the two explicit modes are accepted", () => {
  assert.equal(APPEARANCE_KEY, "siamsil.theme");
  for (const mode of ["light", "dark"]) assert.equal(normalizeAppearance(mode), mode);
  for (const bad of [undefined, null, "", "Dark", "sepia", 1, {}, "system", "system "]) assert.equal(normalizeAppearance(bad), DEFAULT_APPEARANCE);
});

test("existing explicit preferences are preserved and the new key wins", () => {
  const storage = (current: string | null, legacy: string) => ({ getItem: (key: string) => key === APPEARANCE_KEY ? current : key === LEGACY_APPEARANCE_KEY ? legacy : null });
  assert.equal(readAppearance(storage(null, "dark")), "dark");
  assert.equal(readAppearance(storage(null, "system")), "light");
  assert.equal(readAppearance(storage("light", "dark")), "light");
  assert.equal(readAppearance(storage("invalid", "dark")), "light");
});

// Run the boot script against a minimal stand-in for the browser to check what it sets before first paint.
function boot(stored: string | null, prefersDark: boolean, storageThrows = false, legacy: string | null = null, path = "") {
  const attrs: Record<string, string> = {};
  const html = { setAttribute: (name: string, value: string) => { attrs[name] = value; }, style: {} as Record<string, string> };
  const localStorage = {
    getItem: (key: string) => { if (storageThrows) throw new Error("blocked"); return key === APPEARANCE_KEY ? stored : key === LEGACY_APPEARANCE_KEY ? legacy : null; },
    setItem: (key: string, value: string) => { assert.equal(key, APPEARANCE_KEY); stored = value; },
  };
  const window = { matchMedia: () => ({ matches: prefersDark }), location: { pathname: path } };
  new Function("localStorage", "document", "window", "matchMedia", APPEARANCE_BOOT_SCRIPT)(
    localStorage, { documentElement: html }, window, window.matchMedia);
  return { theme: attrs["data-app-theme"], scheme: html.style.colorScheme };
}

test("boot migrates the legacy choice to the canonical key", () => {
  const values = new Map([[LEGACY_APPEARANCE_KEY, "dark"]]);
  const localStorage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value) };
  const html = { setAttribute() {}, style: {} };
  new Function("localStorage", "document", APPEARANCE_BOOT_SCRIPT)(localStorage, { documentElement: html });
  assert.equal(values.get(APPEARANCE_KEY), "dark");
});

test("the boot script applies the saved mode before paint", () => {
  assert.deepEqual(boot("dark", false), { theme: "dark", scheme: "dark" });
  assert.deepEqual(boot("light", true), { theme: "light", scheme: "light" });
  assert.deepEqual(boot("system", true), { theme: "light", scheme: "light" });
  assert.deepEqual(boot("system", false), { theme: "light", scheme: "light" });
  assert.deepEqual(boot(null, false, false, "dark"), { theme: "dark", scheme: "dark" });
  assert.deepEqual(boot("light", true, false, "dark"), { theme: "light", scheme: "light" });
});

test("the boot script falls back to light for nothing, junk, or blocked storage", () => {
  for (const stored of [null, "", "sepia", "DARK"]) assert.equal(boot(stored, true).theme, "light", String(stored));
  assert.equal(boot(null, true, true).theme, "light");
});

test("only the home page opens dark for a visitor with no saved choice; Translate and the rest open light, and any saved choice wins", () => {
  assert.equal(defaultAppearanceFor("/"), "dark");
  assert.equal(defaultAppearanceFor(""), "light", "an unknown path is not the home page");
  assert.equal(defaultAppearanceFor("/zomitranslate"), "light");
  assert.equal(defaultAppearanceFor("/zomitranslate/"), "light");
  for (const path of ["/zomidictionary", "/bible", "/about", "", null, undefined]) assert.equal(defaultAppearanceFor(path), "light", String(path));
  const empty = { getItem: () => null };
  assert.equal(readAppearance(empty, "/zomitranslate"), "light");
  assert.equal(readAppearance(empty, "/"), "dark");
  assert.equal(readAppearance({ getItem: (key: string) => (key === APPEARANCE_KEY ? "light" : null) }, "/"), "light", "an explicit light choice wins on the home page");
  assert.equal(readAppearance(empty, "/bible"), "light");
  assert.equal(readAppearance({ getItem: (key: string) => (key === APPEARANCE_KEY ? "light" : null) }, "/zomitranslate"), "light");
  assert.equal(readAppearance({ getItem: (key: string) => (key === APPEARANCE_KEY ? "dark" : null) }, "/bible"), "dark");
});

test("the boot script applies the same route default before paint without saving it as a choice", () => {
  assert.equal(boot(null, false, false, null, "/zomitranslate").theme, "light");
  assert.equal(boot(null, false, true, null, "/zomitranslate").theme, "light", "blocked storage");
  assert.equal(boot("light", false, false, null, "/zomitranslate").theme, "light", "an explicit light choice wins");
  assert.equal(boot(null, false, false, null, "/zomidictionary").theme, "light");
  assert.equal(boot(null, false, false, null, "/").theme, "dark", "the home page default");
  assert.equal(boot(null, false, true, null, "/").theme, "dark", "blocked storage");
  assert.equal(boot("light", false, false, null, "/").theme, "light", "an explicit light choice wins");
  const values = new Map<string, string>();
  const localStorage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value) };
  const html = { setAttribute() {}, style: {} };
  new Function("localStorage", "document", "window", APPEARANCE_BOOT_SCRIPT)(localStorage, { documentElement: html }, { location: { pathname: "/zomitranslate" } });
  assert.equal(values.size, 0, "the default is not stored");
});
