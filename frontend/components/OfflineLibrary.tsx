"use client";

import { useCallback, useEffect, useState } from "react";
import StatusNotice from "@/components/StatusNotice";
import { groupSavedPages, type SavedPage } from "@/lib/offline";
import { useOnline } from "@/lib/useOnline";

const PAGE_CACHE_PREFIX = "siamsil-pages-";

async function readSaved(): Promise<SavedPage[]> {
  const names = (await caches.keys()).filter((name) => name.startsWith(PAGE_CACHE_PREFIX));
  const pages: SavedPage[] = [];
  for (const name of names) {
    const cache = await caches.open(name);
    for (const request of await cache.keys()) {
      const response = await cache.match(request);
      const html = response ? await response.text() : "";
      const match = /<title[^>]*>([^<]*)<\/title>/i.exec(html);
      const url = new URL(request.url);
      pages.push({ href: `${url.pathname}${url.search}`, title: match ? match[1] : "" });
    }
  }
  return pages;
}

/** Lists the pages saved on this device for offline reading, grouped, with a way to remove them. */
export default function OfflineLibrary() {
  const [pages, setPages] = useState<SavedPage[] | null>(null);
  const [supported, setSupported] = useState(true);
  const online = useOnline();
  const [cleared, setCleared] = useState(false);

  // Reads the saved pages; the results arrive asynchronously, so no state is set during the effect itself.
  const load = useCallback(() => {
    const available = "caches" in window && "serviceWorker" in navigator;
    const read = available ? readSaved() : Promise.resolve<SavedPage[]>([]);
    read.then((found) => { setSupported(available); setPages(found); }, () => setPages([]));
  }, []);

  useEffect(() => {
    load();
    const onMessage = (event: MessageEvent) => { if (event.data?.type === "siamsil:offline-cleared") { setCleared(true); load(); } };
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return () => navigator.serviceWorker?.removeEventListener("message", onMessage);
  }, [load]);

  const clear = () => navigator.serviceWorker?.controller?.postMessage({ type: "siamsil:clear-offline" });

  if (!supported) {
    return <StatusNotice tone="info" title="Offline reading isn't available in this browser">Siamsil still works here online. Saved words and translations in your Workspace stay on this device.</StatusNotice>;
  }
  if (pages === null) return <p className="offline-note" role="status">Checking this device…</p>;

  const groups = groupSavedPages(pages);
  return (
    <>
      {!online ? <StatusNotice tone="offline" title="You're offline">The pages below work without a connection. Anything else will load when you&apos;re back online.</StatusNotice> : null}
      {groups.length === 0 ? (
        <StatusNotice tone="empty" title="Nothing saved yet">Open a Bible chapter, a dictionary search or any page while online, and it will be kept here for reading offline.</StatusNotice>
      ) : groups.map((group) => (
        <section key={group.title} className="offline-group" aria-labelledby={`offline-${group.key}`}>
          <h2 id={`offline-${group.key}`}>{group.title}</h2>
          <ul>
            {group.pages.map((page) => <li key={page.href}><a href={page.href}>{page.label}</a></li>)}
          </ul>
        </section>
      ))}
      <section className="offline-group offline-manage" aria-labelledby="offline-manage">
        <h2 id="offline-manage">On a shared device?</h2>
        <p>Saved pages stay in this browser until you remove them. Your saved words and translations are in <a href="/workspace">My Workspace</a>.</p>
        <button type="button" className="offline-clear" onClick={clear} disabled={!navigator.serviceWorker?.controller}>Remove saved pages</button>
        {cleared ? <p className="offline-note" role="status">Saved pages removed.</p> : null}
      </section>
    </>
  );
}
