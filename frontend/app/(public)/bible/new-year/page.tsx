import type { Metadata, Viewport } from "next";
import { Bodoni_Moda, Cormorant } from "next/font/google";
import NewYearVerse from "@/components/NewYearVerse";
import { NEW_YEAR, parseLook, parseSelection, versePath, ZOMI_GREETING } from "@/lib/new-year-verse";

/** Invitation-style lettering, loaded on this page only. */
const lettering = Cormorant({ subsets: ["latin"], weight: ["600"], style: ["normal", "italic"], variable: "--font-lettering" });
const numerals = Bodoni_Moda({ subsets: ["latin"], weight: ["500"], style: ["italic"], variable: "--font-numerals" });

/** This page is always dark, so the browser's own bars should be too. */
export const viewport: Viewport = { colorScheme: "dark", themeColor: "#08090d" };

type Props = { searchParams: Promise<{ lang?: string; ref?: string; v?: string; look?: string }> };

const GREETING = `Happy New Year ${NEW_YEAR} (${ZOMI_GREETING})`;
/** Raise this when the pictures change, so apps that kept the old one fetch it again. */
const PICTURE_VERSION = 2;
const TITLE = "Bible Verse for New Year 2027";
const DESCRIPTION = "Happy New Year 2027! Open a Bible verse in Zomi, English and Burmese, and share it with family and friends.";

/** Each shared verse shows its own picture on Facebook and in chats (made by scripts/new-year-previews.mjs). */
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const params = await searchParams;
  const selection = parseSelection(params.lang, params.ref, params.v);
  const image = `/new-year/${selection?.reference.id ?? "isaiah-41-10"}.jpg?v=${PICTURE_VERSION}`;
  return {
    title: TITLE,
    description: DESCRIPTION,
    alternates: { canonical: "/bible/new-year" },
    openGraph: {
      type: "website", siteName: "Siamsil Literature", title: GREETING, description: DESCRIPTION,
      // Facebook posts the address given here, so it must be the shared verse and not the plain page.
      url: selection ? versePath(selection) : "/bible/new-year",
      images: [{ url: image, width: 1200, height: 630, alt: "Happy New Year 2027 with a Bible verse" }],
    },
    twitter: { card: "summary_large_image", title: GREETING, description: DESCRIPTION, images: [image] },
  };
}

export default async function NewYearPage({ searchParams }: Props) {
  const params = await searchParams;
  return <NewYearVerse look={parseLook(params.look)} fonts={`${lettering.variable} ${numerals.variable}`} initialSelection={parseSelection(params.lang, params.ref, params.v)} />;
}
