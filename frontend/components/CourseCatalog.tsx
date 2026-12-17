"use client";

import { useState } from "react";
import Link from "next/link";
import type { LearningEntry } from "@/lib/api";
import StatusNotice from "@/components/StatusNotice";

export default function CourseCatalog({ groups, unavailable }: { groups: Record<string, LearningEntry[]>; unavailable: boolean }) {
  const [selected, setSelected] = useState<string | null>(null);
  const collections = Object.entries(groups).filter(([, entries]) => entries.length > 0);
  const entries = selected === null ? [] : groups[selected] ?? [];

  if (selected !== null) {
    return <section aria-labelledby="collection-title">
      <button className="courses-back courses-button-link" type="button" onClick={() => setSelected(null)}>← All collections</button>
      <h2 id="collection-title">{selected}</h2>
      <p>{entries.length} learning {entries.length === 1 ? "item" : "items"}</p>
      <ol className="courses-lessons">
        {entries.map((entry) => <li key={entry.id}>
          {entry.sub_category && <span className="courses-meta">{entry.sub_category}</span>}
          <p><strong>English:</strong> {entry.english}</p>
          <p lang="ctd"><strong>Zomi:</strong> {entry.zomi}</p>
          {entry.notes && <p>{entry.notes}</p>}
          <p className="courses-meta">{entry.verified ? "Reviewed" : "Unreviewed"}{entry.source ? ` · Source: ${entry.source}` : ""}</p>
        </li>)}
      </ol>
    </section>;
  }

  return <section aria-labelledby="courses-title">
    <h2 id="courses-title">Browse learning</h2>
    <p>Choose a collection to read its learning items.</p>
    {unavailable && <StatusNotice tone="error" title="Zomi collections couldn't be loaded" compact>The citizenship practice below still works. Please try again later for the Zomi collections.</StatusNotice>}
    {!unavailable && collections.length === 0 && <StatusNotice tone="empty" title="No Zomi collections yet" compact>Collections appear here once teachers have reviewed them.</StatusNotice>}
    <div className="courses-grid">
      {collections.map(([name, items]) => <button type="button" className="courses-card" key={name} onClick={() => setSelected(name)}>
        <strong>{name}</strong><span>{items.length} learning {items.length === 1 ? "item" : "items"}</span><span>Open collection →</span>
      </button>)}
      <Link className="courses-card" href="/learning/citizenship"><strong>U.S. Citizenship Test</strong><span>10-question practice preview</span><span>Start practice →</span></Link>
    </div>
  </section>;
}
