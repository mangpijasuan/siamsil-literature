"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { IconSearch } from "@/components/Icons";
import { searchDictionary, type DictionaryEntry } from "@/lib/api";
type Match = { entry: DictionaryEntry; direction: "en-ctd" | "ctd-en" };
type Result = { query: string; matches: Match[]; failed: boolean };
export default function HomeDictionarySearch() {
  const [text, setText] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const query = text.trim();
  useEffect(() => {
    if (query.length < 2) return;
    let current = true;
    const timer = setTimeout(() => {
      Promise.allSettled([searchDictionary(query, { direction: "en-ctd", limit: 4 }), searchDictionary(query, { direction: "ctd-en", limit: 4 })]).then(([english, zomi]) => {
        if (!current) return;
        const seen = new Set<number>();
        const matches: Match[] = [];
        for (const [response, direction] of [[english, "en-ctd"], [zomi, "ctd-en"]] as const) {
          if (response.status !== "fulfilled") continue;
          for (const entry of response.value.results) if (!seen.has(entry.id)) { seen.add(entry.id); matches.push({ entry, direction }); }
        }
        setResult({ query, matches: matches.slice(0, 6), failed: english.status === "rejected" || zomi.status === "rejected" });
      });
    }, 350);
    return () => { current = false; clearTimeout(timer); };
  }, [query]);
  const ready = query.length >= 2 && result?.query === query;
  return <div className="home-dictionary-search">
    <form className="sr-search" action="/zomidictionary" method="GET" role="search">
      <input type="search" name="q" value={text} onChange={event => setText(event.target.value)} placeholder="Search English or Zomi words" aria-label="Search English or Zomi dictionary" autoComplete="off" required />
      <button type="submit" aria-label="Search dictionary"><IconSearch size={20} /></button>
    </form>
    {query.length >= 2 && <div className="home-search-results" aria-live="polite">
      {!ready ? <p>Searching…</p> : <>
        {result.matches.length > 0 && <ul>{result.matches.map(({ entry, direction }) => <li key={entry.id}><Link href={`/zomidictionary?q=${encodeURIComponent(direction === "en-ctd" ? entry.english : entry.zomi || query)}&dir=${direction}`}><strong>{direction === "en-ctd" ? entry.english : entry.zomi}</strong><span>{direction === "en-ctd" ? entry.zomi : entry.english}</span><small>{entry.flagged ? "Flagged" : entry.verified ? "Verified" : "Unreviewed"}</small></Link></li>)}</ul>}
        {result.failed ? <p>Some results are unavailable. Try the full dictionary search.</p> : result.matches.length === 0 ? <p>No matching entries found.</p> : null}
      </>}
    </div>}
  </div>;
}
