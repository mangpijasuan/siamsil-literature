"use client";

import { useRef, useState } from "react";
import HomeDictionarySearch from "@/components/HomeDictionarySearch";
import { IconSearch } from "@/components/Icons";

const TABS = [
  { id: "dictionary", label: "Dictionary" },
  { id: "translate", label: "Translate" },
] as const;
type Tab = (typeof TABS)[number]["id"];

/** Try the product without leaving the home page: look up a word, or hand text to Translate. Both are plain GET forms, so they work without JavaScript once the tab is chosen. */
export default function HomeHeroSearch() {
  const [tab, setTab] = useState<Tab>("dictionary");
  const buttons = useRef<Record<Tab, HTMLButtonElement | null>>({ dictionary: null, translate: null });

  function onKey(event: React.KeyboardEvent, index: number) {
    const last = TABS.length - 1;
    const next = event.key === "ArrowRight" ? (index === last ? 0 : index + 1) : event.key === "ArrowLeft" ? (index === 0 ? last : index - 1) : event.key === "Home" ? 0 : event.key === "End" ? last : -1;
    if (next < 0) return;
    event.preventDefault();
    setTab(TABS[next].id);
    buttons.current[TABS[next].id]?.focus();
  }

  return (
    <div className="sl-try">
      <div role="tablist" aria-label="Try Siamsil" className="sl-tabs">
        {TABS.map((item, index) => (
          <button key={item.id} ref={(el) => { buttons.current[item.id] = el; }} type="button" role="tab" id={`sl-tab-${item.id}`} aria-selected={tab === item.id} aria-controls={`sl-panel-${item.id}`} tabIndex={tab === item.id ? 0 : -1} onClick={() => setTab(item.id)} onKeyDown={(event) => onKey(event, index)}>{item.label}</button>
        ))}
      </div>
      <div role="tabpanel" id="sl-panel-dictionary" aria-labelledby="sl-tab-dictionary" hidden={tab !== "dictionary"}>
        <HomeDictionarySearch />
      </div>
      <div role="tabpanel" id="sl-panel-translate" aria-labelledby="sl-tab-translate" hidden={tab !== "translate"}>
        <form className="sr-search sl-translate-form" action="/zomitranslate" method="GET">
          <label className="sl-visually-hidden" htmlFor="sl-translate-text">Text to translate</label>
          <input id="sl-translate-text" type="text" name="q" placeholder="Type a word or sentence" autoComplete="off" maxLength={500} required />
          <label className="sl-visually-hidden" htmlFor="sl-translate-dir">Direction</label>
          <select id="sl-translate-dir" name="dir" defaultValue="en-ctd">
            <option value="en-ctd">English to Zomi</option>
            <option value="ctd-en">Zomi to English</option>
          </select>
          <button type="submit" aria-label="Translate"><IconSearch size={20} /></button>
        </form>
        <p className="sl-try-note">Opens Siamsil Translate. Stored translations show their source; machine-made ones are labelled unreviewed.</p>
      </div>
    </div>
  );
}
