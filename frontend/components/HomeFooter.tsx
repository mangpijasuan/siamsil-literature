import Link from "next/link";
import BrandWordmark from "@/components/BrandWordmark";
import { ACCOUNTS_AVAILABLE } from "@/lib/accounts";
import styles from "./HomeFooter.module.css";

const GROUPS = [
  { title: "Literature", links: [["Dictionary", "/zomidictionary"], ["Translate", "/zomitranslate"], ["Bible", "/bible"], ["Library", "/library"], ["Songs & Hymns", "/songs"], ["Learn", "/learning"], ["SI", "/chat"], ["Church Hub", "/church-manager/index.html"]] },
  { title: "Publishing & resources", links: [["Bookstore", "/bookstore"], ["Publisher", "/publisher"], ["Resources", "/resources"], ["About the Zomi language", "/zomi-language"], ["Products", "/products"], ["Services", "/#services"], ["About", "/about"], ["Help", "/help"], ["Invite a friend", "/invite"]] },
  { title: "Account", links: [["Plans & pricing", "/pricing"], ...(ACCOUNTS_AVAILABLE ? [["Sign in", "/signin"], ["Sign up", "/signup"]] as const : []), ["Workspace & appearance", "/workspace"]] },
] as const;

export default function HomeFooter() {
  return (
    <footer className={styles.footer} role="contentinfo" aria-label="Siamsil footer">
      <div className={styles.inner}>
        <div className={styles.grid}>
          <div className={styles.brand}>
            <Link href="/literature"><BrandWordmark variant="white" literatureLogo /></Link>
            <p>Siamsil Literature · A digital home for language, literature and cultural preservation.</p>
            <p><span className={styles.languageLabel}>ISO 639-3:</span> <span className={styles.languageCode}>ctd</span> · Zomi</p>
            <p>Sources are identified where available. Unreviewed language material is labelled and source permissions govern its use.</p>
            <Link className={styles.source} href="/resources">Source provenance →</Link>
          </div>
          {GROUPS.map(({ title, links }) => <nav key={title} className={styles.nav} aria-label={`Footer ${title}`}><h2>{title}</h2><ul>{links.map(([label, href]) => <li key={href}>{href.endsWith(".html") ? <a href={href}>{label}</a> : <Link href={href}>{label}</Link>}</li>)}</ul>{title === "Account" && <p className={styles.accountNote}>Public accounts and paid subscriptions are not yet available. Workspace preferences are browser-local.</p>}</nav>)}
        </div>
        <div className={styles.bottom}><p>© {new Date().getUTCFullYear()} <Link href="/">Siamsil Technologies</Link>. <Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link></p><p>Source materials retain their respective rights and attribution. Siamsil&apos;s code is open source under the MIT license: <a href="https://github.com/mangpijasuan/siamsil-literature">GitHub</a>.</p></div>
      </div>
    </footer>
  );
}
