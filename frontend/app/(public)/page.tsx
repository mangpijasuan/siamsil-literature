import Link from "next/link";
import { IconAI, IconAcademic, IconArrow, IconBook, IconCross, IconChurch, IconInfo, IconLibrary, IconMusic, IconTranslate } from "@/components/Icons";
import HomeFooter from "@/components/HomeFooter";
import HomeApiPreview from "@/components/HomeApiPreview";
import HomeHeroSearch from "@/components/HomeHeroSearch";
import PublishingPreview from "@/components/PublishingPreview";
import LiteraturePlans from "@/components/LiteraturePlans";
import { getDailyVerse, getHealth, getWordOfDay } from "@/lib/api";
import type { BibleVerse, DictionaryEntry } from "@/lib/api";
import { SITE_URL, websiteJsonLd } from "@/lib/site";
import "../siamsil-home.css";
import "../home-reference.css";
import "../landing.css";

const FEATURES = [
  { href: "/zomidictionary", title: "Dictionary", subtitle: "Look up English and Zomi words, with their source", Icon: IconBook },
  { href: "/zomitranslate", title: "Translate", subtitle: "Find stored translations. Unreviewed ones are labelled", Icon: IconTranslate },
  { href: "/chat", title: "SI", subtitle: "Siamsil Intelligence · Source-grounded assistance", Icon: IconAI },
  { href: "/bible", title: "Bible", subtitle: "Read, search and study", Icon: IconCross },
  { href: "/library", title: "Library", subtitle: "Explore books and cultural resources", Icon: IconLibrary },
  { href: "/songs", title: "Songs & Hymns", subtitle: "Free Zomi worship song reader · catalog subject to availability", Icon: IconMusic },
  { href: "/learning", title: "Learn", subtitle: "Lessons and reviewed phrases", Icon: IconAcademic },
  { href: "/church-manager/index.html", title: "Church Hub", subtitle: "Private, in-browser tools for churches", Icon: IconChurch, plain: true },
];
const SUGGESTIONS = ["water", "family", "thank you", "school", "love", "God"];
// What anyone can use without paying or signing in. Every line matches what the app does today (see /about).
const FREE_TOOLS = [
  "Dictionary lookup in English and Zomi",
  "The Zomi Bible versions Siamsil may show",
  "Authorized hymns and worship songs when the catalog is available",
  "Translations Siamsil already holds, with their source",
  "Everyday phrases reviewed by Zomi teachers",
  "Siamsil Intelligence answers that show where they come from",
  "Your own workspace of saved words and progress",
];
const DATA_PRINCIPLES = [
  { title: "Labelled honestly", text: "Machine-made translations are marked unreviewed. Siamsil does not approve its own translations." },
  { title: "People decide", text: "Human editorial decisions establish correct Zomi under the Siamsil Zomi Standard Form. AI suggestions are not approvals." },
  { title: "Sources respected", text: "Every source has a recorded permission status. Text Siamsil may not show is kept out." },
  { title: "Your data stays with you", text: "Workspace saved words, history and progress are stored in this browser. Public account registration and cross-device sync are not yet available." },
];
function compact(value: number) {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (value >= 10_000) return `${Math.round(value / 1000)}K`;
  return value.toLocaleString();
}
async function loadHome() {
  const [health, verse, word] = await Promise.allSettled([getHealth(), getDailyVerse(), getWordOfDay()]);
  const language = health.status === "fulfilled" ? (health.value.language as Record<string, number> | null | undefined) : undefined;
  const metadata = health.status === "fulfilled" ? (health.value.metadata?.counts as Record<string, number> | undefined) : undefined;
  const stats = [
    { label: "Dictionary entries", value: language?.dictionary_entries ?? 0 },
    { label: "Example sentences", value: language?.parallel_sentences ?? 0 },
    { label: "Bible verses", value: metadata?.bible_verses ?? 0 },
  ].filter(({ value }) => value > 0);
  return { stats, entries: language?.dictionary_entries ?? 0, verse: verse.status === "fulfilled" ? verse.value : null, word: word.status === "fulfilled" ? word.value : null };
}
function WordPanel({ word }: { word: DictionaryEntry | null }) {
  return <section className="sr-panel sr-daily-card" aria-labelledby="sr-word-heading">
    <div className="sr-daily-heading"><span className="sr-daily-icon" aria-hidden="true"><IconBook size={22} /></span><div><span className="sr-eyebrow sr-eyebrow-dark" lang="ctd">Tuni Ading Kammal</span><h2 id="sr-word-heading">Word of the Day</h2></div></div>
    {word ? <>
      <div className="sr-daily-body"><p className="sr-daily-label">English headword{word.part_of_speech ? ` · ${word.part_of_speech}` : ""}</p><div className="sr-word">{word.english}</div><p className="sr-word-meaning">{word.zomi || word.definition || "Definition not available"}</p></div>
      <div className="sr-daily-meta"><span className="sr-status">{word.verified ? "Verified entry" : "Unreviewed entry"}</span><dl><div><dt>Source</dt><dd>{word.source || "Not provided"}{word.source_reference ? ` · ${word.source_reference}` : ""}</dd></div></dl></div>
    </> : <div className="sr-daily-body"><p className="sr-daily-empty">Word of the day is temporarily unavailable. You can still explore the dictionary.</p></div>}
    <Link href={word ? `/zomidictionary?q=${encodeURIComponent(word.english)}` : "/zomidictionary"} className="sr-daily-link">{word ? "Read full entry" : "Open dictionary"}<IconArrow size={16} /></Link>
  </section>;
}

function VersePanel({ verse }: { verse: BibleVerse | null }) {
  return <section className="sr-panel sr-daily-card" aria-labelledby="sr-verse-heading">
    <div className="sr-daily-heading"><span className="sr-daily-icon" aria-hidden="true"><IconCross size={22} /></span><div><span className="sr-eyebrow sr-eyebrow-dark">Nisim Thalakna</span><h2 id="sr-verse-heading">Daily Verse</h2></div></div>
    {verse ? <>
      <div className="sr-daily-body"><p className="sr-daily-label">Scripture · Zomi</p><blockquote lang="ctd" className="sr-daily-quote">{verse.zomi_iso}</blockquote></div>
      <div className="sr-daily-meta"><span className="sr-status">Scripture reference</span><dl><div><dt>Reference</dt><dd>{verse.reference}</dd></div></dl></div>
    </> : <div className="sr-daily-body"><p className="sr-daily-empty">Daily verse is temporarily unavailable. Visit the Bible reader to explore scripture.</p></div>}
    <Link href="/bible" className="sr-daily-link">Read Bible<IconArrow size={16} /></Link>
  </section>;
}
const REPO = "https://github.com/mangpijasuan/siamsil-literature";
// What Siamsil does, in three sentences that match the app today (see /about and /resources).
const PILLARS = [
  { href: "/zomidictionary", title: "Dictionary & lexicon", Icon: IconBook, tag: "Siamsil Zomi Standard Form", text: "Look up English and Zomi words with their senses, examples and the source of each entry. Every entry is marked verified or unreviewed." },
  { href: "/zomitranslate", title: "Translation", Icon: IconTranslate, tag: "Experimental", text: "English and Tedim Zomi (ctd) translation. Stored translations show their source; machine-made output is labelled unreviewed and never approved automatically." },
  { href: "/about", title: "Human review", Icon: IconInfo, tag: "Owner-reviewed", text: "Correct Zomi is decided by people, under the Siamsil Zomi Standard Form. AI may suggest; it does not approve. Sources and their permission status are recorded." },
];
export default async function Home() {
  const { stats, entries, verse, word } = await loadHome();
  const figures = [
    ...stats.map(({ label, value }) => ({ value: compact(value), label, live: true })),
    { value: "Recorded", label: "Permission status for every source", live: false },
  ];
  return <div className="sr-home sl-home">
    {SITE_URL && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: websiteJsonLd(SITE_URL) }} />}
    <section className="sl-hero" aria-labelledby="sr-title">
      <div className="sl-hero-grid">
        <div className="sl-hero-main">
          <p className="sl-badge"><span className="sl-badge-dot" aria-hidden="true" /><span>ISO 639-3: <code>ctd</code> · Web-first &amp; API-first</span></p>
          <h1 id="sr-title" className="sl-title">The digital home for the <em>Zomi language.</em></h1>
          <p className="sl-lede">A source-labelled English–Zomi dictionary, experimental translation and Scripture, in one place, for learners, scholars and developers.</p>
          <HomeHeroSearch />
          <div className="sl-quick"><span>Try:</span>{SUGGESTIONS.map(term => <Link className="sl-chip" key={term} href={`/zomidictionary?q=${encodeURIComponent(term)}`}>{term}</Link>)}</div>
          <div className="sl-ctas"><Link className="sl-btn sl-btn-primary" href="/zomidictionary">Explore the dictionary</Link><a className="sl-btn sl-btn-outline" href="#api">See the API</a></div>
        </div>
        <aside className="sl-ledger" aria-labelledby="sl-ledger-title">
          <h2 id="sl-ledger-title" className="sl-ledger-title">Siamsil in numbers</h2>
          <dl>{figures.map(({ value, label, live }) => <div className="sl-ledger-row" key={label}><dt>{label}</dt><dd className={live ? "sl-figure" : "sl-figure sl-figure-text"}>{value}</dd></div>)}</dl>
        </aside>
      </div>
    </section>
    <div className="sl-content">
      <section className="sl-section" aria-labelledby="sl-pillars-title">
        <p className="sl-kicker">What it is</p>
        <h2 id="sl-pillars-title">One platform for the language, with its sources in view.</h2>
        <ul className="sl-pillars">{PILLARS.map(({ href, title, Icon, tag, text }) => <li key={title}><Link href={href} className="sl-pillar"><span className="sl-pillar-icon" aria-hidden="true"><Icon size={26} /></span><span className="sl-pillar-tag">{tag}</span><span className="sl-pillar-title">{title}</span><span className="sl-pillar-text">{text}</span><span className="sl-pillar-more">Open <IconArrow size={15} /></span></Link></li>)}</ul>
      </section>

      <section className="sl-section" aria-labelledby="free-tools">
        <p className="sl-kicker">Explore</p>
        <h2 id="free-tools">Everything in Siamsil Literature</h2>
        <p className="sr-trust-line">Sources identified where available · Unreviewed translations labelled · <Link href="/resources">Explore our sources</Link></p>
        <nav className="sr-features" aria-label="Explore Siamsil">
          {FEATURES.map(({href,title,subtitle,Icon,plain}) => { const Anchor = plain ? "a" : Link; return <Anchor className="sr-feature" href={href} key={href}>
            <span className="sr-feature-icon" aria-hidden="true"><Icon size={26} /></span>
            <span className="sr-feature-title">{title}</span>
            <span className="sr-feature-copy">{href === "/zomidictionary" && entries > 0 ? `${compact(entries)} words · Source information` : subtitle}</span>
            <IconArrow className="sr-feature-arrow" size={17}/>
          </Anchor>; })}
        </nav>
      </section>

      <div className="sr-reference-grid sr-reference-top">
        <VersePanel verse={verse} />
        <WordPanel word={word} />
      </div>

      <HomeApiPreview />
      <PublishingPreview />
      <LiteraturePlans />

      <div className="sr-about">
        <section className="sr-panel sr-free" aria-labelledby="sr-free-heading">
          <span className="sr-eyebrow sr-eyebrow-dark">Free to Use</span>
          <h2 id="sr-free-heading">Zomi belongs to everyone</h2>
          <p className="sr-about-lede">The public language tools listed below are free to explore without creating an account.</p>
          <ul className="sr-free-list">{FREE_TOOLS.map(item => <li key={item}>{item}</li>)}</ul>
          <p className="sr-account-note">Public sign-in and registration are planned. Your personal workspace is available today on this device.</p>
          <Link className="sr-cta sr-cta-dark" href="/workspace">Open my workspace</Link>
        </section>
        <section className="sr-panel" aria-labelledby="sr-data-heading">
          <div className="sr-panel-head"><div><span className="sr-eyebrow sr-eyebrow-dark">Trust</span><h2 id="sr-data-heading">How Siamsil treats language data</h2></div><Link href="/resources">Our sources →</Link></div>
          <ul className="sr-trust-cards">{DATA_PRINCIPLES.map(({ title, text }, index) => <li key={title}><span className="sr-trust-index" aria-hidden="true">0{index + 1}</span><h3>{title}</h3><p>{text}</p></li>)}</ul>
          <Link className="sr-more" href="/about">About Siamsil →</Link>
        </section>
      </div>

      <section className="sl-involved" aria-labelledby="sl-involved-title">
        <h2 id="sl-involved-title">Get involved</h2>
        <div className="sl-involved-grid">
          <article className="sl-involved-card">
            <h3>Check the language</h3>
            <p>Every entry stays labelled until it is reviewed. See how review works, where each source comes from, and what is still unreviewed.</p>
            <Link className="sl-btn sl-btn-primary" href="/about">How review works</Link>
          </article>
          <article className="sl-involved-card">
            <h3>Build with the API</h3>
            <p>The code and the API contract are public. Read them, run Siamsil yourself, or point your app at the public API.</p>
            <a className="sl-btn sl-btn-primary" href={REPO}>Open the repository</a>
          </article>
        </div>
      </section>
    </div>
    <HomeFooter />
  </div>;
}
