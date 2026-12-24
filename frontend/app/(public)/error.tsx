"use client";

import Link from "next/link";
import { useEffect } from "react";
import StatusNotice from "@/components/StatusNotice";

// Shown when a public page fails while rendering. The header and navigation stay, so people can go elsewhere.
// No error details are shown (production hides them anyway); the reference lets the owner match the server log.
export default function PublicError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  const digest = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : null;
  return (
    <main className="page-state page-state-center">
      <StatusNotice
        tone="error"
        title="This page couldn't be shown"
        onRetry={retry}
        actions={<><Link href="/literature">Go to the home page</Link><Link href="/zomidictionary">Open the Dictionary</Link></>}
      >
        <p>The problem is on our side, not yours. Try again, or use another part of Siamsil in the meantime.</p>
        {digest ? <p className="status-notice-hint">Reference: {digest}</p> : null}
      </StatusNotice>
    </main>
  );
}
