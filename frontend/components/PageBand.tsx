import Link from "next/link";
import type { ReactNode } from "react";

/**
 * The one page header for content pages (owner's choice: a full-width French Navy band): an optional back link, a gold
 * kicker, the serif page title, a one-line summary and room for page controls (a search box, tabs, buttons, a notice).
 * Tool pages (Dictionary, Translate, SI Chat, the Bible reader) keep their compact titles instead.
 */
export default function PageBand({ kicker, title, intro, back, children, id }: {
  kicker?: ReactNode;
  title: ReactNode;
  intro?: ReactNode;
  back?: { href: string; label: string };
  children?: ReactNode;
  id?: string;
}) {
  return (
    <header className="page-band">
      <div className="page-band-inner">
        {back ? <Link className="page-band-back" href={back.href}>← {back.label}</Link> : null}
        {kicker ? <p className="page-band-kicker">{kicker}</p> : null}
        <h1 className="page-band-title" id={id}>{title}</h1>
        {intro ? <p className="page-band-intro">{intro}</p> : null}
        {children ? <div className="page-band-extra">{children}</div> : null}
      </div>
    </header>
  );
}
