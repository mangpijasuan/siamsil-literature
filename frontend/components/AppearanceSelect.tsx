"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import {
  APPEARANCE_EVENT,
  APPEARANCE_KEY,
  DEFAULT_APPEARANCE,
  defaultAppearanceFor,
  LEGACY_APPEARANCE_KEY,
  normalizeAppearance,
  readAppearance,
} from "@/lib/appearance";
import type { Appearance } from "@/lib/appearance";

// Set only when storage is blocked (private mode): the choice then lasts for this visit.
let visitOnlyMode: Appearance | null = null;

function read(): Appearance {
  if (visitOnlyMode) return visitOnlyMode;
  try {
    return readAppearance(localStorage, window.location.pathname);
  } catch {
    return defaultAppearanceFor(window.location.pathname);
  }
}

function apply(mode: Appearance) {
  document.documentElement.setAttribute("data-app-theme", mode);
  document.documentElement.setAttribute("data-bible-theme", mode);
  document.documentElement.style.colorScheme = mode;
  window.dispatchEvent(new Event(APPEARANCE_EVENT));
}

function subscribe(listener: () => void) {
  window.addEventListener(APPEARANCE_EVENT, listener);
  return () => {
    window.removeEventListener(APPEARANCE_EVENT, listener);
  };
}

/** Keep all routes synchronized with changes made in another tab, including the Bible reader. */
export function AppearanceSync() {
  // With no saved choice, a page's own default applies (Translate opens dark), so follow the route.
  const pathname = usePathname();
  useEffect(() => {
    const wanted = read();
    if (document.documentElement.getAttribute("data-app-theme") !== wanted) apply(wanted);
  }, [pathname]);
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.storageArea === localStorage && (event.key === APPEARANCE_KEY || event.key === LEGACY_APPEARANCE_KEY || event.key === null)) {
        visitOnlyMode = null;
        apply(read());
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  return null;
}

export default function AppearanceSelect() {
  const mode = useSyncExternalStore(subscribe, read, () => DEFAULT_APPEARANCE);

  return (
    <select
      className="app-theme-select"
      aria-label="Appearance"
      value={mode}
      onChange={(event) => {
        const next = normalizeAppearance(event.target.value);
        try {
          localStorage.setItem(APPEARANCE_KEY, next);
          visitOnlyMode = null;
        } catch {
          visitOnlyMode = next; // private mode or blocked storage: apply for this visit only
        }
        apply(next);
      }}
    >
      <option value="light">Standard Light</option>
      <option value="dark">Dark Mode</option>
    </select>
  );
}
