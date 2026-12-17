"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import BrandWordmark from "@/components/BrandWordmark";
import PublicHeader from "@/components/PublicHeader";
import { ACCOUNTS_AVAILABLE } from "@/lib/accounts";
import { isWebsiteRoute } from "@/lib/literature";
import { usePathname, useRouter } from "next/navigation";
import {
  IconAI,
  IconAcademic,
  IconBook,
  IconCross,
  IconHome,
  IconLibrary,
  IconMusic,
  IconResources,
  IconSearch,
  IconTranslate,
  IconUser,
} from "./Icons";

type NavTab = {
  href: string;
  Icon: typeof IconHome;
  /** The glyph cut from the design sheet (public/theme/nav-<glyph>.png). */
  glyph?: string;
  label: string;
  short: string;
  hint: string;
  /** A static page outside the Next.js app: opened with a plain link so the browser loads it normally. */
  plain?: boolean;
  /** A small tag after the label, for example where the data is kept. */
  badge?: string;
};

const NAV_GROUPS: Array<{ title: string; tabs: NavTab[] }> = [
  {
    title: "",
    tabs: [{ href: "/", Icon: IconHome, glyph: "home", label: "Home", short: "Home", hint: "Your Zomi library" }],
  },
  {
    title: "Language Tools",
    tabs: [
      { href: "/zomidictionary", Icon: IconBook, glyph: "dictionary", label: "Dictionary", short: "Dictionary", hint: "Zomi–English" },
      { href: "/zomitranslate", Icon: IconTranslate, glyph: "translate", label: "Translate", short: "Translate", hint: "Retrieve known pairs" },
      { href: "/chat", Icon: IconAI, glyph: "ai", label: "SI Chat", short: "SI", hint: "Siamsil Intelligence — retrieval assistant" },
    ],
  },
  {
    title: "Scripture & Worship",
    tabs: [
      { href: "/bible", Icon: IconCross, glyph: "bible", label: "Bible", short: "Bible", hint: "Laisiangtho" },
      { href: "/church-manager/index.html", Icon: IconHome, glyph: "church", label: "Church Hub", short: "Church", hint: "People, giving & learning", plain: true },
      { href: "/songs", Icon: IconMusic, label: "Songs", short: "Songs", hint: "Songs & Hymns · Zomi worship song reader" },
    ],
  },
  {
    title: "Library & Publishing",
    tabs: [
      { href: "/library", Icon: IconLibrary, glyph: "library", label: "Library", short: "Library", hint: "Books & archives" },
      { href: "/learning", Icon: IconAcademic, glyph: "learn", label: "Learn", short: "Learn", hint: "Grammar & phrases" },
      { href: "/bookstore", Icon: IconBook, label: "Bookstore", short: "Books", hint: "In development" },
      { href: "/publisher", Icon: IconResources, label: "Publisher", short: "Publisher", hint: "In development" },
    ],
  },
];
const PROFILE_TAB: NavTab = { href: "/workspace", Icon: IconUser, glyph: "profile", label: "Workspace", short: "Workspace", hint: "Saved words, progress & appearance, kept on this device" };

const SIDEBAR_KEY = "siamsil-sidebar-collapsed";
const DESKTOP_QUERY = "(min-width: 1024px)";

function MenuIcon() {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

// The Siamsil Technology Hub lockup: the quill-and-books mark with the SIAMSIL wordmark and tagline, white and gold on a
// transparent background, for the navy bars. logo-lockup-light.png is the version for light backgrounds; logo-og.png is the
// lockup on navy for link previews. All are built by scripts/build-brand.py (design/brand/README.md).
/** Full-screen tools are titled by name in the top bar, with no emblem. */
const TOOL_TITLES: Record<string, string> = { "/zomitranslate": "Siamsil Translate", "/zomidictionary": "Siamsil Dictionary", "/bible": "Laisiangtho", "/bible/search": "Laisiangtho", "/workspace": "My Workspace", "/learning/citizenship": "Citizenship", "/learning": "Learning", "/learning/courses": "Learning", "/chat": "Siamsil Intelligence" };

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

function NavLink({ tab, pathname, onNavigate }: { tab: NavTab; pathname: string; onNavigate?: () => void }) {
  const active = !tab.plain && isActive(pathname, tab.href);
  const Anchor = tab.plain ? "a" : Link;
  return (
    <Anchor
      href={tab.href}
      className={`side-panel-item${active ? " active" : ""}`}
      title={`${tab.label} — ${tab.hint}`}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
    >
      <span className="side-panel-icon">{tab.glyph ? <span className="st-nav-glyph" style={{ ["--glyph" as string]: `url(/theme/nav-${tab.glyph}.png)` }} aria-hidden="true" /> : <tab.Icon size={26} />}</span>
      <span className="side-panel-copy">
        <span className="side-panel-label">{tab.label}</span>
        {tab.badge ? <span className="side-panel-badge">{tab.badge}</span> : null}
        <span className="side-panel-hint">{tab.hint}</span>
      </span>
      <span className="side-panel-short" aria-hidden="true">{tab.short}</span>
    </Anchor>
  );
}

function Navigation({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  return (
    <nav className="side-panel-nav" aria-label="Primary navigation">
      {NAV_GROUPS.map((group) => (
        <div key={group.title || "home"} className="side-panel-group" role="group" aria-label={group.title || "Home"}>
          {group.title ? <div className="side-panel-group-title" aria-hidden="true">{group.title}</div> : null}
          {group.tabs.map((tab) => (
            <NavLink key={tab.href} tab={tab} pathname={pathname} onNavigate={onNavigate} />
          ))}
        </div>
      ))}
      {/* Workspace and account stay pinned at the foot of the rail. */}
      <div className="side-panel-account" role="group" aria-label="Workspace and account">
        <div className="side-panel-group-title" aria-hidden="true">Workspace &amp; account</div>
        <NavLink tab={PROFILE_TAB} pathname={pathname} onNavigate={onNavigate} />
        {ACCOUNTS_AVAILABLE ? <div className="side-panel-account-actions">
          <Link href="/signin" onClick={onNavigate}>Sign in</Link>
          <Link href="/signup" className="side-panel-signup" onClick={onNavigate}>Sign up</Link>
        </div> : null}
      </div>
    </nav>
  );
}

export default function SidebarNav({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [bibleSearchOpen, setBibleSearchOpen] = useState(false);
  const bibleSearchInput = useRef<HTMLInputElement>(null);
  const bibleSearchButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (bibleSearchOpen) bibleSearchInput.current?.focus();
  }, [bibleSearchOpen]);
  const isPublicRoute = isWebsiteRoute(pathname);
  // Any route change, including browser Back and Forward, closes the mobile drawer.
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    if (mobileOpen) setMobileOpen(false);
  }
  // Desktop starts with the full menu; ☰ shrinks it to an icon rail and the choice is remembered.
  const [collapsed, setCollapsed] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    const media = window.matchMedia(DESKTOP_QUERY);
    const frame = window.requestAnimationFrame(() => {
      try { setCollapsed(localStorage.getItem(SIDEBAR_KEY) === "true"); } catch { /* Storage may be blocked; use the default. */ }
      setIsDesktop(media.matches);
    });
    const onChange = (event: MediaQueryListEvent) => {
      setIsDesktop(event.matches);
      if (event.matches) setMobileOpen(false);
    };
    // The phone's bottom bar "More" button opens the menu drawer.
    const openMenu = () => setMobileOpen(true);
    media.addEventListener("change", onChange);
    window.addEventListener("siamsil:open-menu", openMenu);
    return () => {
      window.cancelAnimationFrame(frame);
      media.removeEventListener("change", onChange);
      window.removeEventListener("siamsil:open-menu", openMenu);
    };
  }, []);

  useEffect(() => {
    document.body.style.overflow = mobileOpen && !isPublicRoute ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen, isPublicRoute]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setMobileOpen(false); menuButton.current?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  function toggleMenu() {
    if (window.matchMedia(DESKTOP_QUERY).matches) {
      setCollapsed((value) => {
        try { localStorage.setItem(SIDEBAR_KEY, String(!value)); } catch { /* Navigation still works without storage. */ }
        return !value;
      });
    } else {
      setMobileOpen((value) => !value);
    }
  }

  const menuExpanded = isDesktop ? !collapsed : mobileOpen;

  // The public landing page has its own simple header: no application rail, top bar or bottom navigation.
  if (isPublicRoute) {
    return (
      <div className="public-landing">
        <a className="skip-to-content" href="#main-content">Skip to main content</a>
        <PublicHeader key={pathname} pathname={pathname} />
        <main id="main-content" tabIndex={-1}>{children}</main>
      </div>
    );
  }

  return (
    <>
      <a className="skip-to-content" href="#main-content">Skip to main content</a>
      <header className={`shell-topbar${collapsed ? " nav-collapsed" : ""}`}>
        <div className="shell-topbar-inner">
          <button
            type="button"
            ref={menuButton}
            className="shell-menu-btn"
            onClick={toggleMenu}
            aria-label={menuExpanded ? "Hide navigation" : "Show navigation"}
            aria-expanded={menuExpanded}
            aria-controls={isDesktop ? "desktop-sidebar" : "mobile-drawer"}
          >
            <MenuIcon />
          </button>

          <Link href="/" className={`shell-brand shell-brand-mobile${TOOL_TITLES[pathname] ? " shell-brand-translate" : ""}`} aria-label={TOOL_TITLES[pathname] ? `${TOOL_TITLES[pathname]}, go to home` : "Siamsil Literature home"}>
            {TOOL_TITLES[pathname] ? <BrandWordmark label={TOOL_TITLES[pathname]} emblem={false} /> : <BrandWordmark literatureLogo />}
          </Link>

          {pathname.startsWith("/bible") && <form className={`bible-header-search${bibleSearchOpen ? " is-open" : ""}`} role="search" aria-label="Search the Bible" action="/bible/search" method="get" onSubmit={(event) => {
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
          }}>{bibleSearchOpen && <input id="bible-header-search-input" ref={bibleSearchInput} type="search" name="q" aria-label="Search Bible words or phrases" placeholder="Search Bible" minLength={2} maxLength={100} required />}<button ref={bibleSearchButton} type={bibleSearchOpen ? "submit" : "button"} aria-label="Search Bible" aria-expanded={bibleSearchOpen} aria-controls={bibleSearchOpen ? "bible-header-search-input" : undefined} onClick={() => { if (!bibleSearchOpen) setBibleSearchOpen(true); }}><IconSearch size={18} /></button></form>}
          {pathname === "/chat" || pathname === "/zomidictionary" || pathname === "/workspace" || pathname.startsWith("/learning") || pathname.startsWith("/bible") ? null : <>
            <form action="/zomidictionary" method="GET" className="shell-topbar-search" role="search">
              <IconSearch size={17} />
              <input name="q" type="search" placeholder="Search the dictionary…" aria-label="Search the dictionary" className="shell-topbar-search-input" />
            </form>
            {pathname !== "/zomitranslate" && pathname !== "/bible" && <Link href="/zomidictionary" className="shell-topbar-search-btn" aria-label="Search the dictionary"><IconSearch size={18} /></Link>}
          </>}
          <div className="shell-account-actions">
            {ACCOUNTS_AVAILABLE ? <>
              <Link href="/signin">Sign in</Link>
              <Link href="/signup" className="shell-signup">Sign up</Link>
            </> : pathname === "/workspace" ? null : <Link href="/workspace" className="shell-signup">My Workspace</Link>}
          </div>
        </div>
      </header>

      <div className="app-shell">
        <aside id="desktop-sidebar" className={`desktop-sidebar${collapsed ? " collapsed" : ""}`} aria-label="Primary">
          <Navigation pathname={pathname} />
        </aside>

        <div className={`mobile-drawer-backdrop${mobileOpen ? " visible" : ""}`} onClick={() => { setMobileOpen(false); menuButton.current?.focus(); }} aria-hidden="true" />
        <aside id="mobile-drawer" className={`mobile-drawer${mobileOpen ? " open" : ""}`} aria-label="Mobile navigation" aria-hidden={!mobileOpen} inert={!mobileOpen}>
          <Navigation pathname={pathname} onNavigate={() => setMobileOpen(false)} />
          <div className="side-panel-foot">Literature in Zomi</div>
        </aside>

        <main id="main-content" className="app-main" tabIndex={-1}>{children}</main>
      </div>
    </>
  );
}
