import type { Metadata } from "next";
import PageBand from "@/components/PageBand";
import OfflineLibrary from "@/components/OfflineLibrary";

export const metadata: Metadata = {
  title: "Available offline",
  description: "Pages you have opened on this device that you can read without a connection.",
  robots: { index: false },
};

// Shown by the service worker when a page has not been saved on this device and there is no connection; also a normal
// page listing what is saved. Static, so it works offline itself.
export default function OfflinePage() {
  return (
    <>
      <PageBand kicker="On this device" title="Available offline" intro="Pages you've opened on this device stay readable without a connection: Bible chapters you've read, dictionary searches and your Workspace." />
      <div className="offline-page">
        <OfflineLibrary />
      </div>
    </>
  );
}
