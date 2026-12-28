import type { Metadata } from "next";
import SongsClient from "@/components/SongsClient";

export const metadata: Metadata = {
  title: "Zomi Songs",
  description: "Browse authorized Zomi hymns and worship songs.",
  alternates: { canonical: "/songs" },
};

export default function SongsPage() {
  return <SongsClient />;
}
