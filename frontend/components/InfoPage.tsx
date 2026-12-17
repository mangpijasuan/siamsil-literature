import type { ReactNode } from "react";
import PageBand from "@/components/PageBand";

/** A plain reading page for About, Help and Resources. Only statements the project can stand behind. */
export default function InfoPage({ eyebrow, title, intro, children }: { eyebrow: string; title: string; intro: string; children: ReactNode }) {
  return (
    <>
      <PageBand kicker={eyebrow} title={title} intro={intro} />
      <article className="st-doc">
        <div className="st-doc-body">{children}</div>
      </article>
    </>
  );
}
