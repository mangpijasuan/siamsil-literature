"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import PublicHeader from "@/components/PublicHeader";
import { isWebsiteRoute, TOOL_GROUPS, type ToolLink } from "@/lib/literature";
import { usePathname, useRouter } from "next/navigation";
import { IconAI, IconAcademic, IconBook, IconCross, IconHome, IconLibrary, IconMusic, IconSearch, IconTranslate } from "./Icons";

/** The rail's picture for each tool: a glyph cut from the design sheet (public/theme/nav-<glyph>.png) or an icon. */
const TOOL_ICONS: Record<string, { Icon: typeof IconHome; glyph?: string; hint: string }> = {
  "/zomidictionary": { Icon: IconBook, glyph: "dictionary", hint: "Zomi–English" },
  "/zomitranslate": { Icon: IconTranslate, glyph: "translate", hint: "Retrieve known pairs" },
  "/chat": { Icon: IconAI, glyph: "ai", hint: "Siamsil Intelligence — retrieval assistant" },
  "/bible": { Icon: IconCross, glyph: "bible", hint: "Laisiangtho" },
  "/songs": { Icon: IconMusic, hint: "Zomi worship song reader" },
  "/church-manager/index.html": { Icon: IconHome, glyph: "church", hint: "People, giving & learning" },
  "/library": { Icon: IconLibrary, glyph: "library", hint: "Books & archives" },
  "/learning": { Icon: IconAcademic, glyph: "learn", hint: "Grammar & phrases" },
};

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function RailLink({ item, pathname }: { item: ToolLink; pathname: string }) {
  const active = !item.plain && isActive(pathname, item.href);
  const picture = TOOL_ICONS[item.href] ?? { Icon: IconHome, hint: "" };
  const Anchor = item.plain ? "a" : Link;
  return (
    <Anchor
      href={item.href}
      className={`side-panel-item${active ? " active" : ""}`}
      title={picture.hint ? `${item.label} — ${picture.hint}` : item.label}
      aria-current={active ? "page" : undefined}
    >
      <span className="side-panel-icon">{picture.glyph ? <span className="st-nav-glyph" style={{ ["--glyph" as string]: `url(/theme/nav-${picture.glyph}.png)` }} aria-hidden="true" /> : <picture.Icon size={26} />}</span>
      <span className="side-panel-copy">
        <span className="side-panel-label">{item.label}</span>
        {picture.hint ? <span className="side-panel-hint">{picture.hint}</span> : null}
      </span>
    </Anchor>
  );
}

/** The tool rail on tool pages: the same tools, names and groups as the header's Products menu (TOOL_GROUPS). */
function ToolRail({ pathname }: { pathname: string }) {
  return (
    <nav className="side-panel-nav" aria-label="Tools">
      {TOOL_GROUPS.map((group) => (
        <div key={group.title} className="side-panel-group">
          <div className="side-panel-group-title" aria-hidden="true">{group.title}</div>
          {group.items.map((item) => <RailLink key={item.href} item={item} pathname={pathname} />)}
        </div>
      ))}
    </nav>
  );
}

export default function SidebarNav({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [bibleSearchOpen, setBibleSearchOpen] = useState(false);
  const bibleSearchInput = useRef<HTMLInputElement>(null);
  const bibleSearchButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (bibleSearchOpen) bibleSearchInput.current?.focus();
  }, [bibleSearchOpen]);

  // Public pages: the header only. Tool pages: the same header, with the tool rail beside the page on wide screens.
  if (isWebsiteRoute(pathname)) {
    return (
      <div className="public-landing">
        <a className="skip-to-content" href="#main-content">Skip to main content</a>
        <PublicHeader key={pathname} pathname={pathname} />
        <main id="main-content" tabIndex={-1}>{children}</main>
      </div>
    );
  }

  const bibleSearch = pathname.startsWith("/bible") ? (
    <form className={`bible-header-search${bibleSearchOpen ? " is-open" : ""}`} role="search" aria-label="Search the Bible" action="/bible/search" method="get" onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const query = String(data.get("q") ?? "").trim();
      if (query.length < 2) return;
      const current = new URLSearchParams(window.location.search);
      const next = new URLSearchParams({ q: query });
      for (const key of ["v", "compare"]) { const value = current.get(key); if (value) next.set(key, value); }
      setBibleSearchOpen(false);
      router.push(`/bible/search?${next.toString()}`);
    }} onKeyDown={(event) => {
      if (event.key === "Escape" && bibleSearchOpen) {
        event.preventDefault();
        setBibleSearchOpen(false);
        bibleSearchButton.current?.focus();
      }
    }}>{bibleSearchOpen && <input id="bible-header-search-input" ref={bibleSearchInput} type="search" name="q" aria-label="Search Bible words or phrases" placeholder="Search Bible" minLength={2} maxLength={100} required />}<button ref={bibleSearchButton} type={bibleSearchOpen ? "submit" : "button"} aria-label="Search Bible" aria-expanded={bibleSearchOpen} aria-controls={bibleSearchOpen ? "bible-header-search-input" : undefined} onClick={() => { if (!bibleSearchOpen) setBibleSearchOpen(true); }}><IconSearch size={18} /></button></form>
  ) : null;

  return (
    <>
      <a className="skip-to-content" href="#main-content">Skip to main content</a>
      <PublicHeader key={pathname} pathname={pathname} extra={bibleSearch} />
      <div className="app-shell app-shell-unified">
        <aside id="desktop-sidebar" className="desktop-sidebar tool-rail" aria-label="Tools">
          <ToolRail pathname={pathname} />
        </aside>
        <main id="main-content" className="app-main" tabIndex={-1}>{children}</main>
      </div>
    </>
  );
}
