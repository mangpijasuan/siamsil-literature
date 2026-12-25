import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import CompanyWordmark from "@/components/CompanyWordmark";
import { COMPANY_DESCRIPTION, COMPANY_EMAIL, COMPANY_NAME, COMPANY_TAGLINE, SITE_URL, companyJsonLd, websiteJsonLd } from "@/lib/site";
import styles from "./company.module.css";

// The company's front page: who Siamsil Technologies is and the products that exist. Literature's own home is /literature.
export const metadata: Metadata = {
  title: { absolute: `${COMPANY_NAME} — ${COMPANY_TAGLINE}` },
  description: COMPANY_DESCRIPTION,
  alternates: { canonical: "/" },
  icons: { icon: [{ url: "/siamsil-mark.svg", type: "image/svg+xml" }] },
  openGraph: {
    type: "website", siteName: COMPANY_NAME, title: COMPANY_NAME, description: COMPANY_DESCRIPTION,
    ...(SITE_URL ? { images: [{ url: "/siamsil-technologies-og.png", alt: COMPANY_NAME }] } : {}),
  },
  twitter: { card: "summary", title: COMPANY_NAME, description: COMPANY_DESCRIPTION },
};

const LITERATURE_LINKS = [["Dictionary", "/zomidictionary"], ["Bible", "/bible"], ["Translate", "/zomitranslate"], ["Library", "/library"]] as const;

// Web Services prices are the founder's decision; change them only on the founder's word.
const WEB_SERVICES = [
  { name: "Starter website", price: "$750", unit: "one time", items: ["Up to 5 pages", "Works on phones, tablets and computers", "Contact button and map"] },
  { name: "Business website", price: "$1,500", unit: "one time", items: ["Up to 10 pages", "Everything in Starter", "Contact form, photo gallery and events or news"] },
  { name: "Care plan", price: "$49", unit: "per month", items: ["Hosting and backups", "Security updates", "Small text and photo changes"] },
] as const;

const SERVICES = [
  { title: "Website design and development", text: "Accessible, responsive websites for organizations, churches and businesses." },
  { title: "Custom web applications", text: "Purpose-built dashboards, management systems and operational workflows." },
  { title: "Mobile app development", text: "iOS and Android application design and development using shared backend services." },
  { title: "AI and automation", text: "Practical AI-assisted workflows with human oversight, privacy and cost controls." },
  { title: "Church and community technology", text: "Digital tools for membership, communication, events and accountable donation records." },
  { title: "Maintenance and modernization", text: "Accessibility, security and performance work on existing websites and software." },
] as const;

export default function CompanyPage() {
  return <div className={styles.page}>
    {SITE_URL && <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: companyJsonLd(SITE_URL) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: websiteJsonLd(SITE_URL) }} />
    </>}
    <a className="skip-to-content" href="#products">Skip to products</a>
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link href="/" className={styles.brand} aria-label={`${COMPANY_NAME} home`}><Image src="/siamsil-s-emblem-reversed.svg" alt="" width={54} height={54} priority unoptimized /><CompanyWordmark className={styles.wordmark} /></Link>
        <nav aria-label="Main"><Link href="/literature">Literature</Link><a href="#products">Products</a><a href="#services">Services</a></nav>
      </div>
    </header>
    <main>
      <section className={styles.hero} aria-labelledby="company-title">
        <div className={styles.inner}>
          <div>
            <h1 id="company-title">Practical software for communities and local businesses.</h1>
            <p>Siamsil Technologies makes tools for the Zomi language, independent restaurants and churches.</p>
            <a className={styles.primary} href="#products">See products</a>
          </div>
        </div>
      </section>
      <section id="products" className={styles.products} aria-labelledby="products-title">
        <h2 id="products-title">Products</h2>
        <div className={styles.grid}>
          <article className={`${styles.card} ${styles.wide}`}>
            <Image className={styles.books} src="/literature-books-quill-transparent.png" alt="" width={1425} height={1104} unoptimized />
            <div>
              <p className={`${styles.status} ${styles.live}`}>Available now</p>
              <h3>Siamsil Literature</h3>
              <p>The digital home for the Zomi language: an English–Zomi dictionary, the Bible, translation and a library.</p>
              <div className={styles.actions}>
                <Link className={styles.primary} href="/literature">Open Literature</Link>
                <ul aria-label="Go straight to">{LITERATURE_LINKS.map(([label, href]) => <li key={href}><Link href={href}>{label}</Link></li>)}</ul>
              </div>
            </div>
          </article>
          {/* Not a Siamsil product: a separate service on the Siamsil API, with its own terms (see /products). */}
          <article className={styles.card}>
            <p className={styles.status}>Separate service, built on the Siamsil API</p>
            <h3>ZomiGPT</h3>
            <p>An AI chat app for Zomi that uses Siamsil&apos;s dictionary and language data.</p>
            <a className={styles.secondary} href="https://zomigpt.com" target="_blank" rel="noopener noreferrer">Open ZomiGPT<span className="sr-only"> (opens a new tab)</span></a>
          </article>
          <article className={styles.card}>
            <p className={styles.status}>Preview with sample data</p>
            <h3>Church Hub</h3>
            <p>Members, attendance, giving and events for churches. Records stay in your own browser.</p>
            <a className={styles.secondary} href="/church-manager/index.html">Try the preview</a>
          </article>
          <article className={styles.card}>
            <p className={styles.status}>Coming soon</p>
            <h3>Restaurant Ordering System</h3>
            <p>Online ordering, point of sale and a kitchen screen for independent restaurants.</p>
          </article>
        </div>
      </section>
      <section id="services" className={styles.services} aria-labelledby="services-title">
        <div className={styles.inner}>
          <h2 id="services-title">Services</h2>
          <p>The kinds of work we can take on for businesses, churches and communities. Tell us what you need.</p>
          <h3 className={styles.group}>Web Services</h3>
          <div className={styles.prices}>{WEB_SERVICES.map(({ name, price, unit, items }) => <article key={name}>
            <h4>{name}</h4>
            <p className={styles.price}><span>From</span> <strong>{price}</strong> <span>{unit}</span></p>
            <ul>{items.map(item => <li key={item}>{item}</li>)}</ul>
          </article>)}</div>
          <p className={styles.note}>You get a written quote before any work starts. Domain names are paid separately.</p>
          <h3 className={styles.group}>What we can build</h3>
          <ul className={styles.list}>{SERVICES.map(({ title, text }) => <li key={title}><h4>{title}</h4><p>{text}</p></li>)}</ul>
          <div className={styles.contact}><a className={styles.primary} href={`mailto:${COMPANY_EMAIL}`}>Contact us</a><p>Or write to <strong>{COMPANY_EMAIL}</strong></p></div>
        </div>
      </section>
    </main>
    <footer className={styles.footer}>
      <div className={styles.inner}><p>© {new Date().getUTCFullYear()} {COMPANY_NAME}. All rights reserved.</p><p><Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link></p><p>{COMPANY_TAGLINE}</p></div>
    </footer>
  </div>;
}
