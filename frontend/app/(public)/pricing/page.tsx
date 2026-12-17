import type { Metadata } from "next";
import LiteraturePlans from "@/components/LiteraturePlans";
import PageBand from "@/components/PageBand";

export const metadata: Metadata = { title: "Plans & pricing", description: "Free Siamsil Literature tools and planned Starter and Pro memberships.", alternates: { canonical: "/pricing" } };

export default function PricingPage() {
  return <div className="literature-page"><PageBand kicker="SIAMSIL LITERATURE" title="Plans and pricing" intro="Keep exploring the language for free. Paid subscriptions are not active yet." /><div className="literature-page-content"><LiteraturePlans /></div></div>;
}
