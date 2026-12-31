"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ApiError, describeApiProblem, getBibleVersionBooks, getBibleVersionChapter, getBibleVersions } from "@/lib/api";
import { bibleHref, formatReference, bookLabel } from "@/lib/bible/references";
import { canExportText, chooseVersion, findVerse, NEW_YEAR, pickReference, versePath, type Selection, type VerseLanguage, type Version } from "@/lib/new-year-verse";
import type { Problem } from "@/lib/problems";
import StatusNotice from "@/components/StatusNotice";
import { IconCross } from "@/components/Icons";
import styles from "./NewYearVerse.module.css";

type Card = { selection: Selection; version: Version; text: string; label: string; bibleUrl: string; sharePath: string };

function unavailable(): never {
  throw new ApiError({ status: 503, code: "verse_unavailable", message: "This verse or edition is unavailable." });
}

async function loadCard(selection: Selection): Promise<Card> {
  const version = chooseVersion((await getBibleVersions()).versions, selection.language, selection.versionId);
  if (!version) return unavailable();
  const book = (await getBibleVersionBooks(version.id)).books.find(item =>
    item.code.toUpperCase() === selection.reference.code && item.chapters.includes(selection.reference.chapter));
  if (!book) return unavailable();
  const chapter = await getBibleVersionChapter(version.id, book.book_id, selection.reference.chapter);
  if (chapter.version.id !== version.id || chapter.book.book_id !== book.book_id || chapter.chapter !== selection.reference.chapter) return unavailable();
  const row = findVerse(chapter.verses, selection.reference.verse);
  if (!row) return unavailable();
  return {
    selection, version: chapter.version, text: row.text,
    label: formatReference(bookLabel(chapter.book), chapter.chapter, row.label),
    bibleUrl: bibleHref({ v: version.id, book: book.book_id, chapter: chapter.chapter, compare: "none" }, row.verse),
    sharePath: versePath(selection, version.id),
  };
}

/** Word wrapping for an original raster card, without truncating verse text or credits. */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const result: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? line + " " + word : word;
      if (ctx.measureText(candidate).width <= maxWidth) { line = candidate; continue; }
      if (line) result.push(line);
      line = "";
      for (const glyph of word) {
        if (line && ctx.measureText(line + glyph).width > maxWidth) { result.push(line); line = ""; }
        line += glyph;
      }
    }
    result.push(line);
  }
  return result;
}

async function downloadCard(card: Card) {
  const fullText = canExportText(card.version);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Image export unavailable");
  if (document.fonts) await document.fonts.ready;
  const credit = card.version.name + (card.version.copyright ? "\n" + card.version.copyright : "");
  const link = "siamsil.org" + card.sharePath;
  const content = fullText ? card.text : "Read this verse in the Siamsil Bible.";
  canvas.width = 1080;
  ctx.font = "44px Georgia, serif";
  const quoteLines = wrap(ctx, content, 860);
  ctx.font = "600 38px Arial, sans-serif";
  const referenceLines = wrap(ctx, card.label, 860);
  ctx.font = "25px Arial, sans-serif";
  const creditLines = wrap(ctx, credit, 860);
  const linkLines = wrap(ctx, link, 860);
  canvas.height = Math.max(1350, 650 + quoteLines.length * 66 + referenceLines.length * 52 + creditLines.length * 36 + linkLines.length * 36);
  const height = canvas.height;
  const gradient = ctx.createLinearGradient(0, 0, 1080, height);
  gradient.addColorStop(0, "#101e37"); gradient.addColorStop(.6, "#183153"); gradient.addColorStop(1, "#0c172b");
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, 1080, height);
  ctx.strokeStyle = "#d4af37"; ctx.lineWidth = 3; ctx.strokeRect(50, 50, 980, height - 100);
  ctx.strokeStyle = "rgba(212,175,55,.38)"; ctx.lineWidth = 2; ctx.strokeRect(63, 63, 954, height - 126);
  ctx.fillStyle = "#e8c773"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = "600 30px Arial, sans-serif"; ctx.fillText("SIAMSIL  ·  LAISIANGTHO", 540, 124);
  ctx.font = "600 32px Arial, sans-serif"; ctx.fillText("HAPPY NEW YEAR", 540, 204);
  ctx.font = "136px Georgia, serif"; ctx.fillText(String(NEW_YEAR), 540, 305);
  ctx.fillRect(425, 401, 230, 2);
  let y = 482;
  function lines(items: string[], font: string, color: string, leading: number) {
    if (!ctx) return;
    ctx.font = font; ctx.fillStyle = color;
    for (const line of items) { ctx.fillText(line, 540, y); y += leading; }
  }
  lines(quoteLines, "44px Georgia, serif", "#ffffff", 66);
  y += 22;
  lines(referenceLines, "600 38px Arial, sans-serif", "#e8c773", 52);
  y += 16;
  lines(creditLines, "25px Arial, sans-serif", "#e1e6f0", 36);
  y += 30;
  lines(linkLines, "25px Arial, sans-serif", "#e1e6f0", 36);
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(result => result ? resolve(result) : reject(new Error("Image export failed")), "image/png"));
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = "Siamsil-2027-" + card.selection.reference.id + ".png";
  document.body.appendChild(anchor); anchor.click(); anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export default function NewYearVerse({ initialLanguage, initialSelection }: { initialLanguage: VerseLanguage; initialSelection: Selection | null }) {
  const [language, setLanguage] = useState<VerseLanguage>(initialLanguage);
  const [card, setCard] = useState<Card | null>(null);
  const [busy, setBusy] = useState(Boolean(initialSelection));
  const [problem, setProblem] = useState<Problem | null>(null);
  const [actionMessage, setActionMessage] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [manualLink, setManualLink] = useState(false);
  const lastSelection = useRef<Selection | null>(initialSelection);
  const generation = useRef(0);

  useEffect(() => {
    const token = ++generation.current;
    if (initialSelection) loadCard(initialSelection)
      .then(result => { if (generation.current === token) setCard(result); })
      .catch(error => { if (generation.current === token) setProblem(describeApiProblem(error, "Bible verse")); })
      .finally(() => { if (generation.current === token) setBusy(false); });
    return () => { generation.current += 1; };
  }, [initialSelection]);

  async function receive(selection: Selection) {
    const token = ++generation.current;
    lastSelection.current = selection;
    setBusy(true); setProblem(null); setActionMessage(""); setManualLink(false);
    try {
      const result = await loadCard(selection);
      if (generation.current !== token) return;
      setCard(result);
      window.history.replaceState(null, "", result.sharePath);
    } catch (error) {
      if (generation.current === token) setProblem(describeApiProblem(error, "Bible verse"));
    } finally {
      if (generation.current === token) setBusy(false);
    }
  }

  function changeLanguage(next: VerseLanguage) {
    if (next === language) return;
    generation.current += 1;
    setLanguage(next); setCard(null); setProblem(null); setActionMessage(""); setManualLink(false); setBusy(false);
    lastSelection.current = null;
    window.history.replaceState(null, "", "/bible/new-year?lang=" + next);
  }

  async function share() {
    if (!card) return;
    const url = new URL(card.sharePath, window.location.origin).href;
    try {
      if (navigator.share) {
        await navigator.share({ title: "A Bible verse for " + NEW_YEAR, url });
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setActionMessage("Verse link copied.");
        return;
      }
    } catch (error) { if (error instanceof DOMException && error.name === "AbortError") return; }
    setManualLink(true);
    setActionMessage("Copy the link below to share this verse.");
  }

  async function download() {
    if (!card || downloading) return;
    setDownloading(true); setActionMessage("");
    try { await downloadCard(card); setActionMessage("Your image is ready to save."); }
    catch { setActionMessage("The image could not be created. Please try again, or share the verse link."); }
    finally { setDownloading(false); }
  }

  return (
    <section className={styles.section} aria-label="New Year verse picker">
      <div className={styles.controls}>
        <div className={styles.languages} role="group" aria-label="Bible language">
          <button type="button" aria-pressed={language === "zomi"} disabled={busy || downloading} onClick={() => changeLanguage("zomi")}>Zomi</button>
          <button type="button" aria-pressed={language === "english"} disabled={busy || downloading} onClick={() => changeLanguage("english")}>English</button>
        </div>
        <button className={styles.primary} disabled={busy || downloading} onClick={() => void receive({ language, reference: pickReference(card?.selection.reference.id) })}>{busy ? "Finding your verse…" : card ? "Receive another verse" : "Receive my verse"}</button>
      </div>
      {problem && <StatusNotice problem={problem} onRetry={lastSelection.current ? () => { if (lastSelection.current) void receive(lastSelection.current); } : undefined} />}
      <div className={styles.card} aria-busy={busy} aria-live="polite">
        <p className={styles.brand}>SIAMSIL <span aria-hidden="true">·</span> LAISIANGTHO</p>
        <div className={styles.cross} aria-hidden="true"><IconCross size={26} /></div>
        <p className={styles.greeting}>Happy New Year</p>
        <div className={styles.year}>{NEW_YEAR}</div>
        <div className={styles.rule} aria-hidden="true" />
        {card ? <>
          <blockquote className={styles.verse} lang={card.selection.language === "zomi" ? "ctd" : "en"}>{card.text}</blockquote>
          <Link className={styles.reference} href={card.bibleUrl}>{card.label}</Link>
          <p className={styles.credit}>{card.version.name}{card.version.copyright && <><br />{card.version.copyright}</>}</p>
        </> : <p className={styles.prompt}>{busy ? "Loading Scripture…" : "Tap Receive my verse to select a passage for reflection in the new year."}</p>}
      </div>
      {card && <div className={styles.actions}>
        <button type="button" className={styles.secondary} disabled={busy || downloading} onClick={() => void share()}>Share verse link</button>
        <button type="button" className={styles.secondary} disabled={busy || downloading} onClick={() => void download()}>{downloading ? "Creating image…" : canExportText(card.version) ? "Download verse image" : "Download reference card"}</button>
        {!canExportText(card.version) && <p className={styles.note}>The reference card includes the address of the full verse on Siamsil.</p>}
        {manualLink && <label className={styles.linkLabel}>Shareable link<input readOnly value={typeof window === "undefined" ? card.sharePath : new URL(card.sharePath, window.location.origin).href} onFocus={event => event.currentTarget.select()} /></label>}
      </div>}
      {actionMessage && <p role="status" className={styles.note}>{actionMessage}</p>}
      <p className={styles.footer}><Link href="/bible">Explore the Bible →</Link></p>
    </section>
  );
}
