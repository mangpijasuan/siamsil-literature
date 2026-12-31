import type { Metadata } from "next";
import PageBand from "@/components/PageBand";
import NewYearVerse from "@/components/NewYearVerse";
import styles from "@/components/NewYearVerse.module.css";
import { parseLanguage, parseSelection } from "@/lib/new-year-verse";

export const metadata: Metadata = {
  title: "Bible Verse for New Year 2027",
  description: "Welcome 2027 with an uplifting Bible verse in Zomi or English. Read the passage, save a card and share the verse link with friends.",
  alternates: { canonical: "/bible/new-year" },
};

export default async function NewYearPage({ searchParams }: { searchParams: Promise<{ lang?: string; ref?: string; v?: string }> }) {
  const params = await searchParams;
  const initialSelection = parseSelection(params.lang, params.ref, params.v);
  return <>
    <div className={styles.compactBand}><PageBand title="A Bible verse for 2027" intro="Welcome the new year with Scripture, prayer and reflection." back={{ href: "/bible", label: "Bible" }} /></div>
    <NewYearVerse initialLanguage={parseLanguage(params.lang)} initialSelection={initialSelection} />
  </>;
}
