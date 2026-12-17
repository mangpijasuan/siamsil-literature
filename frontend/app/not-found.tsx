import type { Metadata } from "next";
import Link from "next/link";
import BottomNav from "@/components/BottomNav";
import SidebarNav from "@/components/SidebarNav";
import StatusNotice from "@/components/StatusNotice";

export const metadata: Metadata = { title: { absolute: "Page not found · Siamsil" }, robots: { index: false } };

// Unmatched URLs are not inside any route group, so the public shell is added here. Private areas (the owner's Studio)
// do not use this page for their own routes. The search sends people to the Dictionary, Siamsil's main tool.
export default function NotFound() {
  return (
    <>
      <SidebarNav>
        <main className="page-state page-state-center">
          <p className="page-state-code" aria-hidden="true">404</p>
          <StatusNotice
            tone="empty"
            title="Page not found"
            className="status-notice-404"
            actions={<><Link href="/">Home</Link><Link href="/zomidictionary">Dictionary</Link><Link href="/bible">Bible</Link><Link href="/library">Library</Link></>}
          >
            <p>The link may be old or mistyped. Search the Dictionary, or go to one of these pages.</p>
            <form action="/zomidictionary" className="page-state-search" role="search">
              <label htmlFor="not-found-search" className="sr-only">Search the Dictionary</label>
              <input id="not-found-search" name="q" type="search" placeholder="Search English or Zomi words" />
              <button type="submit">Search</button>
            </form>
          </StatusNotice>
        </main>
      </SidebarNav>
      <BottomNav />
    </>
  );
}
