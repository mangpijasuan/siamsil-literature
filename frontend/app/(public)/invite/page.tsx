import type { Metadata } from "next";
import InviteActions from "@/components/InviteActions";
import PageBand from "@/components/PageBand";

export const metadata: Metadata = {
  title: "Invite a friend",
  description: "Share Siamsil with family, friends and your church by message, email or QR code.",
  alternates: { canonical: "/invite" },
};

export default function InvitePage() {
  return (
    <>
      <PageBand kicker="Share" title="Invite a friend" intro="Share the free Zomi dictionary, translation and Bible with family, friends and your church." />
      <InviteActions />
    </>
  );
}
