"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconBook, IconCross, IconLibrary, IconTranslate } from "./Icons";
import { TAB_BAR, activeTab, hidesTabBar } from "@/lib/literature";
import { isTextEntry } from "@/lib/commandSearch";

function IconWorkspace({ size = 22, filled = false }: { size?: number; filled?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 3.5h12a1 1 0 0 1 1 1V21l-7-4.2L5 21V4.5a1 1 0 0 1 1-1Z" />
    </svg>
  );
}

const ICONS: Record<string, (props: { size?: number; filled?: boolean }) => React.ReactNode> = {
  "/zomidictionary": IconBook,
  "/bible": IconCross,
  "/zomitranslate": IconTranslate,
  "/library": IconLibrary,
  "/workspace": IconWorkspace,
};

/**
 * The phone tab bar: Dictionary, Bible, Translate, Library and Workspace, one tap away on every page (phones only; wider
 * screens have the header and the tool rail). It steps aside while the keyboard is open, so it never sits on top of it.
 */
export default function BottomNav() {
  const pathname = usePathname();
  const current = activeTab(pathname);
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    const onFocusIn = (event: FocusEvent) => setTyping(isTextEntry(event.target as HTMLElement | null));
    const onFocusOut = () => setTyping(false);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => { document.removeEventListener("focusin", onFocusIn); document.removeEventListener("focusout", onFocusOut); };
  }, []);

  if (hidesTabBar(pathname)) return null;

  return (
    <nav className={`tab-bar${typing ? " is-typing" : ""}`} aria-label="Main sections">
      {TAB_BAR.map(({ href, label }) => {
        const active = current === href;
        const Icon = ICONS[href];
        return (
          <Link key={href} href={href} className={`tab-bar-item${active ? " is-active" : ""}`} aria-current={active ? "page" : undefined}>
            <span className="tab-bar-icon"><Icon size={22} filled={active} /></span>
            <span className="tab-bar-label">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
