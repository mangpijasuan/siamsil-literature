"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ApiError, describeApiProblem, getBibleVersionBooks, getBibleVersionChapter, getBibleVersions } from "@/lib/api";
import { bibleHref, formatReference, bookLabel } from "@/lib/bible/references";
import { canExportText, chooseCardVersions, findVerse, LANGUAGE_LABELS, NEW_YEAR, pickReference, versePath, type Selection, type VerseLanguage, type Version } from "@/lib/new-year-verse";
import type { Problem } from "@/lib/problems";
import StatusNotice from "@/components/StatusNotice";
import { IconCross } from "@/components/Icons";
import styles from "./NewYearVerse.module.css";

type Passage = { language: VerseLanguage; version: Version; text: string; label: string; bibleUrl: string };
type Card = { selection: Selection; passages: Passage[]; missing: VerseLanguage[]; sharePath: string };

function unavailable(): never {
  throw new ApiError({ status: 503, code: "verse_unavailable", message: "This verse or edition is unavailable." });
}

async function loadPassage(selection: Selection, language: VerseLanguage, version: Version): Promise<Passage> {
  const book = (await getBibleVersionBooks(version.id)).books.find(item =>
    item.code.toUpperCase() === selection.reference.code && item.chapters.includes(selection.reference.chapter));
  if (!book) return unavailable();
  const chapter = await getBibleVersionChapter(version.id, book.book_id, selection.reference.chapter);
  if (chapter.version.id !== version.id || chapter.book.book_id !== book.book_id ||
      chapter.book.code.toUpperCase() !== selection.reference.code || chapter.chapter !== selection.reference.chapter) return unavailable();
  const row = findVerse(chapter.verses, selection.reference.verse);
  if (!row) return unavailable();
  return {
    language, version: chapter.version, text: row.text,
    label: formatReference(bookLabel(chapter.book), chapter.chapter, row.label),
    bibleUrl: bibleHref({ v: version.id, book: book.book_id, chapter: chapter.chapter, compare: "none" }, row.verse),
  };
}

async function loadCard(selection: Selection): Promise<Card> {
  const choices = chooseCardVersions((await getBibleVersions()).versions, selection);
  // All three editions use the same curated canonical reference. A failure in one edition
  // must never substitute another passage or discard the other two editions.
  const results = await Promise.allSettled(choices.map(({ language, version }) =>
    version ? loadPassage(selection, language, version) : Promise.reject(new Error("Edition unavailable"))));
  const passages = results.flatMap(result => result.status === "fulfilled" ? [result.value] : []);
  if (!passages.length) return unavailable();
  const missing = choices.filter((_, index) => results[index].status === "rejected").map(choice => choice.language);
  return { selection, passages, missing, sharePath: versePath(selection) };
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

/** The verse's reference as the editions name it, Zomi first: "Late 23:1" and "Psalms 23:1", or one name when they agree. */
function referenceNames(card: Card): string[] {
  return [...new Set(card.passages.map(passage => passage.label))];
}

/** Draw the card as a picture. Only text cleared for redistribution goes in, even though the display card is multilingual;
 * the other editions are named with the address where they can be read. */
async function drawCard(card: Card): Promise<Blob> {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Image export unavailable");
  if (document.fonts) await document.fonts.ready;
  const root = getComputedStyle(document.documentElement);
  const serif = [root.getPropertyValue("--font-playfair").trim(), "Georgia, serif"].filter(Boolean).join(", ");
  const sans = "Arial, sans-serif";
  const full = card.passages.filter(passage => canExportText(passage.version));
  const others = card.passages.filter(passage => !canExportText(passage.version)).map(passage => LANGUAGE_LABELS[passage.language]);
  const invitation = others.length ? `Read it ${full.length ? "also " : ""}in ${others.join(" and ")} at` : "Read it at";
  type Block = { text: string; font: string; color: string; leading: number; after: number };
  const blocks: Block[] = [
    { text: referenceNames(card).join(" · "), font: `600 ${full.length ? 52 : 76}px ${serif}`, color: "#f5d488", leading: full.length ? 66 : 94, after: 36 },
    ...full.flatMap(({ text, version }): Block[] => [
      { text, font: `50px ${serif}`, color: "#ffffff", leading: 76, after: 34 },
      { text: version.name + (version.copyright ? "\n" + version.copyright : ""), font: `23px ${sans}`, color: "#c9d4e4", leading: 34, after: 44 },
    ]),
    { text: invitation, font: `28px ${sans}`, color: "#e1e6f0", leading: 42, after: 0 },
    { text: "siamsil.org" + card.sharePath, font: `600 28px ${sans}`, color: "#f5d488", leading: 42, after: 0 },
  ];
  const measured = blocks.map(block => { ctx.font = block.font; return { ...block, lines: wrap(ctx, block.text, 860) }; });
  const contentHeight = measured.reduce((sum, block) => sum + block.lines.length * block.leading + block.after, 0);
  const top = 440;
  canvas.width = 1080;
  canvas.height = Math.max(1350, top + contentHeight + 130);
  const height = canvas.height;
  const gradient = ctx.createLinearGradient(0, 0, 1080, height);
  gradient.addColorStop(0, "#162941"); gradient.addColorStop(.48, "#10223a"); gradient.addColorStop(1, "#080f1e");
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, 1080, height);
  const light = ctx.createRadialGradient(540, 100, 0, 540, 100, 620);
  light.addColorStop(0, "rgba(232,199,115,.22)"); light.addColorStop(1, "rgba(232,199,115,0)");
  ctx.fillStyle = light; ctx.fillRect(0, 0, 1080, height);
  ctx.strokeStyle = "#d4af37"; ctx.lineWidth = 2; ctx.strokeRect(42, 42, 996, height - 84);
  ctx.strokeStyle = "rgba(232,199,115,.38)"; ctx.lineWidth = 1; ctx.strokeRect(54, 54, 972, height - 108);
  ctx.fillStyle = "#e8c773"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = `600 26px ${sans}`; ctx.fillText("SIAMSIL  ·  LAISIANGTHO", 540, 112);
  ctx.font = `600 32px ${sans}`; ctx.fillText("HAPPY NEW YEAR", 540, 200);
  ctx.font = `600 140px ${serif}`; ctx.fillText(String(NEW_YEAR), 540, 300);
  ctx.fillRect(440, 396, 200, 2);
  // Short verses sit in the middle of the space below the year instead of leaving it empty at the bottom.
  let y = top + 30 + Math.max(0, (height - 130 - top - contentHeight) / 2);
  for (const block of measured) {
    ctx.font = block.font; ctx.fillStyle = block.color;
    for (const line of block.lines) { ctx.fillText(line, 540, y); y += block.leading; }
    y += block.after;
  }
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(result => result ? resolve(result) : reject(new Error("Image export failed")), "image/png"));
}

/** Phones get their share sheet, which offers "Save Image" and messaging apps; a file download is awkward or blocked there.
 * Returns what happened, so the page never says an image was saved when the sheet was closed. */
async function saveCard(card: Card): Promise<"shared" | "downloaded" | "cancelled"> {
  const blob = await drawCard(card);
  const name = "Siamsil-2027-" + card.selection.reference.id + ".png";
  const file = new File([blob], name, { type: "image/png" });
  if (window.matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
      // Any other refusal: fall through to an ordinary download.
    }
  }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = name;
  document.body.appendChild(anchor); anchor.click(); anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return "downloaded";
}

const LANG_TAGS: Record<VerseLanguage, string> = { zomi: "ctd", english: "en", burmese: "my" };

export default function NewYearVerse({ initialSelection }: { initialSelection: Selection | null }) {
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
    setBusy(true); setCard(null); setProblem(null); setActionMessage(""); setManualLink(false);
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

  function receiveAnother() {
    void receive({ reference: pickReference(lastSelection.current?.reference.id) });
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
    try { if (await saveCard(card) === "downloaded") setActionMessage("The image was sent to your downloads."); }
    catch { setActionMessage("The image could not be created. Please try again, or share the verse link."); }
    finally { setDownloading(false); }
  }

  return (
    <section className={styles.section} aria-labelledby="new-year-title">
      <div className={styles.frame}>
        <header className={styles.top}>
          <Link className={styles.back} href="/bible"><span aria-hidden="true">‹</span> Bible</Link>
          <span className={styles.brand}>SIAMSIL <span aria-hidden="true">·</span> LAISIANGTHO</span>
          <span className={styles.topSpacer} aria-hidden="true" />
        </header>
        <div className={styles.card} data-revealed={Boolean(card)}>
          <div className={styles.hero}>
            <div className={styles.cross} aria-hidden="true"><IconCross size={26} /></div>
            <p className={styles.greeting}>Happy New Year</p>
            <h1 id="new-year-title" className={styles.title}>A Bible verse for <span className={styles.year}>{NEW_YEAR}</span></h1>
            <div className={styles.rule} aria-hidden="true" />
          </div>
          <div className={styles.content} aria-busy={busy} aria-live="polite">
            {problem && <StatusNotice className={styles.notice} compact problem={problem} onRetry={() => { const selection = lastSelection.current; if (selection) void receive(selection); }} />}
            {card ? <>
              <h2 className={styles.reference}>{referenceNames(card).map((label, index) => <span key={label}>{index > 0 && " · "}{label}</span>)}</h2>
              <div className={styles.passages}>
                {card.passages.map(passage => <article className={styles.passage} key={passage.language}>
                  <blockquote className={styles.verse} lang={LANG_TAGS[passage.language]}>{passage.text}</blockquote>
                  <Link className={styles.edition} href={passage.bibleUrl} aria-label={`${LANGUAGE_LABELS[passage.language]} · ${passage.version.abbreviation}: read ${passage.label} in the Bible`}>
                    {LANGUAGE_LABELS[passage.language]} · {passage.version.abbreviation}
                  </Link>
                </article>)}
              </div>
              {card.missing.length > 0 && <p className={styles.note}>{card.missing.map(language => LANGUAGE_LABELS[language]).join(", ")} {card.missing.length === 1 ? "edition is" : "editions are"} unavailable for this verse. <button type="button" className={styles.textButton} disabled={busy || downloading} onClick={() => void receive(card.selection)}>Retry</button></p>}
            </> : !problem && <p className={styles.prompt}>{busy ? "Finding your verse…" : "Begin the year with a verse to reflect on, in Zomi, English and Burmese."}</p>}
          </div>
          {card && <div className={styles.details}>
            {card.passages.map(passage => <p key={passage.language}>{passage.version.name}{passage.version.copyright && <> · {passage.version.copyright}</>}</p>)}
            {card.passages.some(passage => !canExportText(passage.version)) && <p>The picture shows full text only for editions free to copy, and names the others. The link opens every verse.</p>}
          </div>}
          <div className={styles.actions} data-revealed={Boolean(card)}>
            {actionMessage && <p role="status" className={styles.note}>{actionMessage}</p>}
            {manualLink && card && <label className={styles.linkLabel}>Shareable link<input readOnly value={typeof window === "undefined" ? card.sharePath : new URL(card.sharePath, window.location.origin).href} onFocus={event => event.currentTarget.select()} /></label>}
            {card ? <>
              <button type="button" className={styles.primary} disabled={busy || downloading} onClick={() => void share()}>Share</button>
              <button type="button" className={styles.secondary} disabled={busy || downloading} onClick={() => void download()}>{downloading ? "Creating…" : "Save picture"}</button>
              <button type="button" className={styles.secondary} disabled={busy || downloading} onClick={receiveAnother}>Another verse</button>
            </> : <button type="button" className={styles.primary} disabled={busy} onClick={receiveAnother}>{busy ? "Finding your verse…" : "Receive my verse"}</button>}
          </div>
        </div>
        <footer className={styles.footer}>siamsil.org</footer>
      </div>
    </section>
  );
}
