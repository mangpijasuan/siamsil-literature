import type { Metadata } from "next";
import Link from "next/link";
import "../services/services.css";
import PageBand from "@/components/PageBand";

export const metadata: Metadata = {
  title: "Products",
  description: "Explore Siamsil's Zomi dictionary, translation, Bible, learning, library, AI tools, and future applications.",
  alternates: { canonical: "/products" },
};

const available = [
  { name: "Dictionary", detail: "Search English and Zomi words, with source and verification labels.", href: "/zomidictionary" },
  { name: "Translate", detail: "Find stored translation pairs; unverified content is identified.", href: "/zomitranslate" },
  { name: "Bible", detail: "Read and search permitted Zomi Bible editions.", href: "/bible" },
  { name: "Library", detail: "Explore books and cultural resources.", href: "/library" },
  { name: "Songs & Hymns", detail: "Free worship song reader; lyrics appear when an authorized catalog is connected.", href: "/songs" },
  { name: "Learn", detail: "Study phrases and learning materials.", href: "/learning" },
  { name: "SI", detail: "Siamsil Intelligence · Source-grounded language assistance.", href: "/chat" },
  { name: "Church Hub", detail: "A private, in-browser app for members, giving, attendance, events and discipleship classes. Records stay on your device.", href: "/church-manager/index.html" },
];
// Separate services built on the Siamsil API. Their own terms and paid features apply; they are not Siamsil products.
const builtOnSiamsil = [
  { name: "ZomiGPT", detail: "An AI chat app for Zomi that uses Siamsil's dictionary and language data through the Siamsil API. A separate service with its own terms and paid features.", href: "https://zomigpt.com", site: "zomigpt.com" },
];
const planned = [
  { name: "Siamsil Publisher", detail: "Original manuscripts, rights review and author royalties.", href: "/publisher" },
  { name: "Siamsil Bookstore", detail: "Free and paid digital editions, with purchases through Siamsil Pay when available.", href: "/bookstore" },
  { name: "iOS & Android", detail: "Native-feeling mobile apps for Siamsil language tools." },
  { name: "Review Center", detail: "Secure editorial verification workspace, currently in development." },
];
export default function ProductsPage() {
  return <div className="svc-page">
    <PageBand kicker="SIAMSIL · PRODUCTS" title="Language, knowledge, and intelligent tools." intro="Discover the Siamsil experiences you can use today and the applications we are developing for the future.">
      <div className="svc-actions"><Link className="svc-primary" href="/zomidictionary">Open Dictionary</Link><Link className="svc-secondary" href="/services">Explore services</Link></div>
    </PageBand>
    <div className="svc-content">
      <div className="svc-section-head"><p className="svc-eyebrow">AVAILABLE EXPERIENCES</p><h2>Explore Siamsil</h2></div>
      <div className="svc-grid">{available.map((item) => <Link className="svc-card svc-product" href={item.href} key={item.name}><h3>{item.name}</h3><p>{item.detail}</p><span className="svc-link">Open product →</span></Link>)}</div>
      <div className="svc-section-head svc-later"><p className="svc-eyebrow">BUILT ON THE SIAMSIL API</p><h2>Apps using Siamsil</h2><p>Separate services that use Siamsil&apos;s language data. Their own terms apply.</p></div>
      <div className="svc-grid">{builtOnSiamsil.map((item) => <a className="svc-card svc-product" href={item.href} key={item.name} target="_blank" rel="noopener noreferrer"><span className="svc-tag">External site</span><h3>{item.name}</h3><p>{item.detail}</p><span className="svc-link">Visit {item.site} ↗<span className="sr-only"> (opens in a new tab)</span></span></a>)}</div>
      <div className="svc-section-head svc-later"><p className="svc-eyebrow">ROADMAP</p><h2>In development or planned</h2><p>These are not advertised as released products.</p></div>
      <div className="svc-grid">{planned.map((item) => <article className="svc-card" key={item.name}><span className="svc-tag">Not released</span><h3>{item.name}</h3><p>{item.detail}</p>{item.href && <Link className="svc-link" href={item.href}>Explore roadmap →</Link>}</article>)}</div>
    </div>
  </div>;
}
