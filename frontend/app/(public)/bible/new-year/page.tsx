import type { Metadata } from "next";
import NewYearVerse from "@/components/NewYearVerse";
import { parseSelection } from "@/lib/new-year-verse";

export const metadata: Metadata = {
  title: "Bible Verse for New Year 2027",
  description: "Welcome 2027 with an uplifting Bible verse in Zomi, English and Burmese. Read the passage, save a card and share it with friends.",
  alternates: { canonical: "/bible/new-year" },
};

export default async function NewYearPage({ searchParams }: { searchParams: Promise<{ lang?: string; ref?: string; v?: string }> }) {
  const params = await searchParams;
  const initialSelection = parseSelection(params.lang, params.ref, params.v);
  return <NewYearVerse initialSelection={initialSelection} />;
}
