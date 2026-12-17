"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import BrandWordmark from "@/components/BrandWordmark";
import { ACCOUNTS_AVAILABLE } from "@/lib/accounts";
import { PRODUCT_LINKS, RESOURCE_LINKS } from "@/lib/literature";

type Menu = "products" | "resources";

export default function PublicHeader({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState<Menu | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileButton = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLElement>(null);
  const productButton = useRef<HTMLButtonElement>(null);
  const resourceButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) { setOpen(null); setMobileOpen(false); }
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, []);

  const dropdown = (key: Menu, label: string, links: readonly { label: string; href: string }[]) => (
    <div className="public-dropdown">
      <button ref={key === "products" ? productButton : resourceButton} type="button" aria-expanded={open === key} aria-controls={`public-${key}`} onClick={() => setOpen(open === key ? null : key)}>{label}<span aria-hidden="true">⌄</span></button>
      <ul id={`public-${key}`} hidden={open !== key} className="public-dropdown-list">
        {links.map(({ label, href }) => <li key={href}>{href.endsWith(".html") ? <a href={href}>{label}</a> : <Link href={href} aria-current={pathname === href ? "page" : undefined} onClick={() => setOpen(null)}>{label}</Link>}</li>)}
      </ul>
    </div>
  );
  return <header ref={root} className="public-header literature-header" onKeyDown={event => {
    if (event.key === "Escape" && mobileOpen) { setMobileOpen(false); mobileButton.current?.focus(); }
    if (event.key === "Escape" && open) { (open === "products" ? productButton : resourceButton).current?.focus(); setOpen(null); }
  }}>
    <Link href="/" aria-label="Siamsil Literature home" className="public-brand" onClick={() => setOpen(null)}><BrandWordmark literatureLogo /></Link>
    <button ref={mobileButton} type="button" className="public-mobile-toggle" aria-expanded={mobileOpen} aria-controls="public-mobile-menu" onClick={() => setMobileOpen(!mobileOpen)}>{mobileOpen ? "Close" : "Menu"}</button>
    <nav className="literature-nav" aria-label="Public navigation" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(null); }}>
      {dropdown("products", "Products", [...PRODUCT_LINKS, { label: "All products", href: "/products" }])}
      <Link href="/bookstore" aria-current={pathname === "/bookstore" ? "page" : undefined} onClick={() => setOpen(null)}>Bookstore</Link>
      <Link href="/publisher" aria-current={pathname === "/publisher" ? "page" : undefined} onClick={() => setOpen(null)}>Publisher</Link>
      {dropdown("resources", "Resources", RESOURCE_LINKS)}
      <Link href="/about" aria-current={pathname === "/about" ? "page" : undefined} onClick={() => setOpen(null)}>About</Link>
    </nav>
    <nav id="public-mobile-menu" className="public-mobile-menu" aria-label="Mobile navigation" hidden={!mobileOpen} onClick={() => setMobileOpen(false)}>
      <Link href="/products">Products</Link>
      <Link href="/bookstore">Bookstore</Link>
      <Link href="/publisher">Publisher</Link>
      <Link href="/resources">Resources</Link>
      <Link href="/about">About</Link>
      {ACCOUNTS_AVAILABLE ? <>
        <Link href="/signin">Sign in</Link>
        <Link href="/signup">Sign up</Link>
      </> : <Link href="/workspace">My Workspace</Link>}
    </nav>
    <div className="public-actions">{ACCOUNTS_AVAILABLE
      ? <><Link className="public-signin" href="/signin" onClick={() => setOpen(null)}>Sign in</Link><Link className="public-start" href="/signup" onClick={() => setOpen(null)}>Sign up</Link></>
      : <Link className="public-start" href="/workspace" onClick={() => setOpen(null)}>My Workspace</Link>}</div>
  </header>;
}
