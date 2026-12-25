"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import BrandWordmark from "@/components/BrandWordmark";
import CommandBar from "@/components/CommandBar";
import { ACCOUNTS_AVAILABLE } from "@/lib/accounts";
import { RESOURCE_LINKS, SITE_LINKS, TOOL_GROUPS, isToolPath, type ToolLink } from "@/lib/literature";

type Menu = "products" | "resources";

/**
 * The one header for every page: public pages and tool pages alike. The tools come from TOOL_GROUPS, the same list the
 * tool rail uses. `extra` is room for a page-specific control, shown before My Workspace. Site search (CommandBar) is on every page.
 */
export default function PublicHeader({ pathname, extra }: { pathname: string; extra?: ReactNode }) {
  const [open, setOpen] = useState<Menu | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileButton = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLElement>(null);
  const productButton = useRef<HTMLButtonElement>(null);
  const resourceButton = useRef<HTMLButtonElement>(null);
  const onTool = isToolPath(pathname);

  useEffect(() => {
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) { setOpen(null); setMobileOpen(false); }
    }
    // The not-found page's bottom bar "More" button asks for the menu.
    const openMenu = () => setMobileOpen(true);
    document.addEventListener("pointerdown", outside);
    window.addEventListener("siamsil:open-menu", openMenu);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("siamsil:open-menu", openMenu);
    };
  }, []);

  const link = ({ label, href, plain }: ToolLink, onNavigate: () => void) => plain
    ? <a href={href}>{label}</a>
    : <Link href={href} aria-current={pathname === href || pathname.startsWith(`${href}/`) ? "page" : undefined} onClick={onNavigate}>{label}</Link>;

  const products = (
    <div className="public-dropdown">
      <button ref={productButton} type="button" className={onTool ? "is-current" : undefined} aria-expanded={open === "products"} aria-controls="public-products" onClick={() => setOpen(open === "products" ? null : "products")}>Products<span aria-hidden="true">⌄</span></button>
      <ul id="public-products" hidden={open !== "products"} className="public-dropdown-list public-dropdown-grouped">
        {TOOL_GROUPS.map((group) => [
          <li key={group.title} className="public-dropdown-group" aria-hidden="true">{group.title}</li>,
          ...group.items.map((item) => <li key={item.href}>{link(item, () => setOpen(null))}</li>),
        ])}
        <li className="public-dropdown-all">{link({ label: "All products", href: "/products" }, () => setOpen(null))}</li>
      </ul>
    </div>
  );

  const resources = (
    <div className="public-dropdown">
      <button ref={resourceButton} type="button" aria-expanded={open === "resources"} aria-controls="public-resources" onClick={() => setOpen(open === "resources" ? null : "resources")}>Resources<span aria-hidden="true">⌄</span></button>
      <ul id="public-resources" hidden={open !== "resources"} className="public-dropdown-list">
        {RESOURCE_LINKS.map((item) => <li key={item.href}>{link(item, () => setOpen(null))}</li>)}
      </ul>
    </div>
  );

  return <header ref={root} className="public-header literature-header" onKeyDown={event => {
    if (event.key === "Escape" && mobileOpen) { setMobileOpen(false); mobileButton.current?.focus(); }
    if (event.key === "Escape" && open) { (open === "products" ? productButton : resourceButton).current?.focus(); setOpen(null); }
  }}>
    <Link href="/literature" className="public-brand" onClick={() => setOpen(null)}><BrandWordmark literatureLogo /></Link>
    <CommandBar />
    <button ref={mobileButton} type="button" className="public-mobile-toggle" aria-expanded={mobileOpen} aria-controls="public-mobile-menu" onClick={() => setMobileOpen(!mobileOpen)}>{mobileOpen ? "Close" : "Menu"}</button>
    <nav className="literature-nav" aria-label="Main navigation" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(null); }}>
      {products}
      {SITE_LINKS.map((item) => <span key={item.href} className="literature-nav-item">{link(item, () => setOpen(null))}</span>)}
      {resources}
      {link({ label: "About", href: "/about" }, () => setOpen(null))}
    </nav>
    <nav id="public-mobile-menu" className="public-mobile-menu" aria-label="Menu" hidden={!mobileOpen} onClick={() => setMobileOpen(false)}>
      {TOOL_GROUPS.map((group) => (
        <div key={group.title} className="public-mobile-group" role="group" aria-label={group.title}>
          <p className="public-mobile-group-title" aria-hidden="true">{group.title}</p>
          {group.items.map((item) => <span key={item.href}>{link(item, () => setMobileOpen(false))}</span>)}
        </div>
      ))}
      <div className="public-mobile-group" role="group" aria-label="Siamsil">
        <p className="public-mobile-group-title" aria-hidden="true">Siamsil</p>
        {[...SITE_LINKS, { label: "Products", href: "/products" }, { label: "Resources", href: "/resources" }, { label: "About", href: "/about" }, { label: "Invite a friend", href: "/invite" }].map((item) => <span key={item.href}>{link(item, () => setMobileOpen(false))}</span>)}
        {ACCOUNTS_AVAILABLE ? <>
          <Link href="/signin">Sign in</Link>
          <Link href="/signup">Sign up</Link>
        </> : <Link href="/workspace" aria-current={pathname === "/workspace" ? "page" : undefined}>My Workspace</Link>}
      </div>
    </nav>
    <div className="public-actions">
      {extra}
      {ACCOUNTS_AVAILABLE
        ? <><Link className="public-signin" href="/signin" onClick={() => setOpen(null)}>Sign in</Link><Link className="public-start" href="/signup" onClick={() => setOpen(null)}>Sign up</Link></>
        : pathname === "/workspace" ? null : <Link className="public-start" href="/workspace" onClick={() => setOpen(null)}>My Workspace</Link>}
    </div>
  </header>;
}
