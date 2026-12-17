"use client";

import Link from "next/link";
import { useOnline } from "@/lib/useOnline";

/** A slim notice under the header while the device is offline; pages opened before still work. */
export default function OfflineBanner() {
  const offline = !useOnline();

  return (
    <div className="offline-banner" role="status" aria-live="polite" hidden={!offline}>
      {offline ? <>
        <span className="offline-banner-dot" aria-hidden="true" />
        <span>You&apos;re offline. Pages you&apos;ve opened before still work.</span>
        <Link href="/offline">See what&apos;s available</Link>
      </> : null}
    </div>
  );
}
