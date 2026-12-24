import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { COMPANY_DESCRIPTION, COMPANY_NAME, COMPANY_TAGLINE, SITE_URL, companyJsonLd, websiteJsonLd } from "@/lib/site";
import styles from "./company.module.css";

// The company's front page: who Siamsil Technologies is and the products that exist. Literature's own home is /literature.
export const metadata: Metadata = {
  title: { absolute: `${COMPANY_NAME} — ${COMPANY_TAGLINE}` },
  description: COMPANY_DESCRIPTION,
  alternates: { canonical: "/" },
  icons: { icon: [{ url: "/siamsil-mark.svg", type: "image/svg+xml" }] },
  openGraph: {
    type: "website", siteName: COMPANY_NAME, title: COMPANY_NAME, description: COMPANY_DESCRIPTION,
    ...(SITE_URL ? { images: [{ url: "/company-og.png", alt: COMPANY_NAME }] } : {}),
  },
  twitter: { card: "summary", title: COMPANY_NAME, description: COMPANY_DESCRIPTION },
};

const LITERATURE_LINKS = [["Dictionary", "/zomidictionary"], ["Bible", "/bible"], ["Translate", "/zomitranslate"], ["Library", "/library"]] as const;

function Mark({ size }: { size: number }) {
  return <Image src="/siamsil-s-emblem-reversed.svg" alt="" width={size} height={size} priority unoptimized />;
}

export default function CompanyPage() {
  return <div className={styles.page}>
    {SITE_URL && <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: companyJsonLd(SITE_URL) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: websiteJsonLd(SITE_URL) }} />
    </>}
    <a className="skip-to-content" href="#products">Skip to products</a>
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link href="/" className={styles.brand} aria-label={`${COMPANY_NAME} home`}><Mark size={40} /><span>SIAMSIL<small>Technologies</small></span></Link>
        <nav aria-label="Products"><Link href="/literature">Literature</Link><a href="#foody">Foody</a><a href="#church-hub">Church Hub</a></nav>
      </div>
    </header>
    <main>
      <section className={styles.hero} aria-labelledby="company-title">
        <div className={styles.inner}>
          <div>
            <h1 id="company-title">Practical software for communities and local businesses.</h1>
            <p>Siamsil Technologies makes tools for the Zomi language, independent restaurants and churches.</p>
            <a className={styles.primary} href="#products">See our products</a>
          </div>
          <div className={styles.heroMark} aria-hidden="true"><Mark size={300} /></div>
        </div>
      </section>
      <section id="products" className={styles.products} aria-labelledby="products-title">
        <h2 id="products-title">Our products</h2>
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
          <article id="foody" className={styles.card}>
            <p className={styles.status}>Coming soon</p>
            <h3>Foody</h3>
            <p>Online ordering, point of sale and a kitchen screen for independent restaurants.</p>
          </article>
          <article id="church-hub" className={styles.card}>
            <p className={styles.status}>Preview with sample data</p>
            <h3>Church Hub</h3>
            <p>Members, attendance, giving and events for churches. Records stay in your own browser.</p>
            <a className={styles.secondary} href="/church-manager/index.html">Try the preview</a>
          </article>
        </div>
      </section>
    </main>
    <footer className={styles.footer}>
      <div className={styles.inner}><p>© {new Date().getUTCFullYear()} {COMPANY_NAME}. All rights reserved.</p><p>{COMPANY_TAGLINE}</p></div>
    </footer>
  </div>;
}
