"use client";

import Image from "next/image";
import { useRef, useState, useSyncExternalStore } from "react";
import { INVITE_EMAIL, INVITE_SMS, INVITE_TEXT, INVITE_TITLE, INVITE_URL } from "@/lib/invite";
import styles from "./InviteActions.module.css";

const never = () => () => {};

/** Ways to pass on the link. Everything happens on the visitor's device: nothing is sent to Siamsil. */
export default function InviteActions() {
  // Only some browsers (mostly phones) have a share sheet, so the button appears once we know.
  const canShare = useSyncExternalStore(never, () => typeof navigator.share === "function", () => false);
  const [message, setMessage] = useState("");
  const link = useRef<HTMLInputElement>(null);

  async function share() {
    try {
      await navigator.share({ title: INVITE_TITLE, text: INVITE_TEXT, url: INVITE_URL });
    } catch (error) {
      if ((error as Error).name !== "AbortError") setMessage("Sharing did not open. Copy the link instead.");
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(INVITE_URL);
      setMessage("Link copied.");
    } catch {
      link.current?.select();
      setMessage("The link is selected. Copy it from here.");
    }
  }

  return (
    <div className={styles.wrap}>
      <section className={styles.card} aria-labelledby="invite-send">
        <h2 id="invite-send">Send the link</h2>
        <p className={styles.text}>{INVITE_TEXT}</p>
        <label className={styles.label} htmlFor="invite-link">Link</label>
        <div className={styles.row}>
          <input id="invite-link" ref={link} className={styles.link} readOnly value={INVITE_URL} onFocus={(event) => event.target.select()} />
          <button type="button" className={styles.primary} onClick={() => void copy()}>Copy link</button>
        </div>
        <div className={styles.row}>
          {canShare && <button type="button" className={styles.button} onClick={() => void share()}>Share</button>}
          <a className={styles.button} href={INVITE_SMS}>Text message</a>
          <a className={styles.button} href={INVITE_EMAIL}>Email</a>
        </div>
        <p className={styles.status} role="status">{message}</p>
        <p className={styles.note}>You choose who gets it. Siamsil does not see your contacts or who you invite.</p>
      </section>
      <section className={styles.card} aria-labelledby="invite-qr">
        <h2 id="invite-qr">Show the QR code</h2>
        <Image className={styles.qr} src="/invite-qr.png" alt="QR code that opens Siamsil Literature" width={220} height={220} unoptimized />
        <p className={styles.note}>Point a phone camera at it to open Siamsil. Save it for a church bulletin, poster or slide.</p>
        <a className={styles.button} href="/invite-qr.png" download="siamsil-qr-code.png">Save QR code</a>
      </section>
    </div>
  );
}
