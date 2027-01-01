"use client";

import { Fragment, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { ApiError, describeApiProblem, getBibleVersionBooks, getBibleVersionChapter, getBibleVersions } from "@/lib/api";
import { bibleHref, formatReference, bookLabel } from "@/lib/bible/references";
import { canExportText, chooseCardVersions, ENGLISH_WISH, findVerse, shortCredit, LANGUAGE_LABELS, NEW_YEAR, pickReference, versePath, withoutBrackets, ZOMI_GREETING, ZOMI_WISH, type Selection, type VerseLanguage, type Version } from "@/lib/new-year-verse";
import type { Problem } from "@/lib/problems";
import StatusNotice from "@/components/StatusNotice";
import Fireworks from "@/components/Fireworks";
import NewYearEnvelope from "@/components/NewYearEnvelope";
import { IconFacebook, IconInstagram } from "@/components/Icons";
import { drawPicture, loadScene, SCENE } from "@/lib/new-year-picture";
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
    language, version: chapter.version, text: withoutBrackets(row.text),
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

/** The verse's reference as the editions name it, Zomi first: "Late 23:1" and "Psalms 23:1", or one name when they agree. */
function referenceNames(card: Card): string[] {
  return [...new Set(card.passages.map(passage => passage.label))];
}

/** Make the picture to share. Only text cleared for redistribution goes in, even though the page shows every edition; the
 * others are named with the address where they can be read. */
async function drawCard(card: Card, root: HTMLElement): Promise<File> {
  const style = getComputedStyle(root);
  const font = (name: string) => [style.getPropertyValue(name).trim(), "Georgia, serif"].filter(Boolean).join(", ");
  const canvas = document.createElement("canvas");
  const full = card.passages.find(passage => canExportText(passage.version));
  const others = card.passages.filter(passage => passage !== full).map(passage => LANGUAGE_LABELS[passage.language]);
  await drawPicture(canvas, 1080, 1350, {
    year: NEW_YEAR,
    zomiGreeting: ZOMI_GREETING,
    reference: referenceNames(card).join(" · "),
    verse: full?.text ?? null,
    credit: full?.version.name ?? null,
    invitation: others.length ? `Read it ${full ? "also " : ""}in ${others.join(" and ")} at` : "Read it at",
    link: "siamsil.org" + card.sharePath,
  }, await loadScene(), { lettering: font("--font-lettering"), numerals: font("--font-numerals"), verse: font("--font-playfair") });
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(result => result ? resolve(result) : reject(new Error("Image export failed")), "image/jpeg", .92));
  return new File([blob], "Siamsil-2027-" + card.selection.reference.id + ".jpg", { type: "image/jpeg" });
}

function downloadFile(file: File) {
  const url = URL.createObjectURL(file);
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = file.name;
  document.body.appendChild(anchor); anchor.click(); anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

const canShareFile = (file: File) => window.matchMedia("(pointer: coarse)").matches && Boolean(navigator.canShare?.({ files: [file] }));

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
function watchMotion(change: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
}

/** The table by the river. Bubbles, city lights and water move over the still picture; positions are percentages of it. */
const LIGHTS = [[84.4, 8], [57.3, 20.5], [76.5, 24], [77, 31], [84.5, 21], [94.6, 24], [55.5, 36], [66, 40], [98.6, 31], [71.5, 27], [3.5, 28], [9, 26], [21, 30], [11.2, 35], [62, 44.6], [92, 44.6]];
function Scene() {
  return (
    <div className={styles.scene}>
      <Image src={SCENE.src} width={SCENE.width} height={SCENE.height} alt="" priority unoptimized />
      <span className={styles.water} />
      {LIGHTS.map(([left, top], index) => <span key={index} className={styles.light} style={{ left: left + "%", top: top + "%", animationDelay: -index * .73 + "s" }} />)}
      {["first", "second"].map(name => <span key={name} className={styles.glass} data-glass={name}>
        {Array.from({ length: 12 }, (_, index) => <i key={index} style={{ left: 12 + (index * 37) % 76 + "%", animationDelay: -index * .41 + "s", animationDuration: 2.4 + (index % 4) * .5 + "s" }} />)}
      </span>)}
    </div>
  );
}

/** The envelope opens once per visit, not each time someone comes back from reading a chapter. */
let envelopeSeen = false;

const LANG_TAGS: Record<VerseLanguage, string> = { zomi: "ctd", english: "en", burmese: "my" };

export default function NewYearVerse({ initialSelection, fonts }: { initialSelection: Selection | null; fonts: string }) {
  const root = useRef<HTMLElement>(null);
  const [card, setCard] = useState<Card | null>(null);
  const [busy, setBusy] = useState(Boolean(initialSelection));
  const [problem, setProblem] = useState<Problem | null>(null);
  const [actionMessage, setActionMessage] = useState("");
  const [manualLink, setManualLink] = useState(false);
  const lastSelection = useRef<Selection | null>(initialSelection);
  const generation = useRef(0);
  const [celebrate, setCelebrate] = useState(0);
  // Movement follows the device's setting until the visitor uses the button.
  const reduced = useSyncExternalStore(watchMotion, () => window.matchMedia(REDUCED_MOTION).matches, () => true);
  const [motionChoice, setMotionChoice] = useState<boolean | null>(null);
  const playing = motionChoice ?? !reduced;
  // "skipped" writes the title at once; "opened" leaves its timing alone, because it is already writing.
  const [envelope, setEnvelope] = useState<"closed" | "opened" | "skipped">(() => envelopeSeen ? "skipped" : "closed");
  const openCard = (how: "opened" | "skipped") => { envelopeSeen = true; setEnvelope(how); };
  // The title writes itself once. Using the Stop button, or changing the device's motion setting, ends that for good.
  const [intro, setIntro] = useState(true);
  useEffect(() => watchMotion(() => { envelopeSeen = true; setEnvelope("skipped"); setIntro(false); }), []);
  useEffect(() => {
    if (envelope !== "closed") return;
    const skip = () => { envelopeSeen = true; setEnvelope("skipped"); };
    window.addEventListener("keydown", skip, { once: true });
    return () => window.removeEventListener("keydown", skip);
  }, [envelope]);
  // Drawn as soon as the verse arrives: phones only open their share sheet right after a tap, not after a wait.
  const picture = useRef<{ card: Card; file: Promise<File> } | null>(null);

  useEffect(() => {
    if (!card || !root.current) return;
    const file = drawCard(card, root.current);
    file.catch(() => { /* reported when the visitor asks for the picture */ });
    picture.current = { card, file };
  }, [card]);

  useEffect(() => {
    const token = ++generation.current;
    if (initialSelection) loadCard(initialSelection)
      .then(result => { if (generation.current === token) { setCard(result); setCelebrate(count => count + 1); } })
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
      setCelebrate(count => count + 1);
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

  function getPicture(current: Card): Promise<File> {
    return picture.current?.card === current ? picture.current.file : drawCard(current, root.current ?? document.documentElement);
  }

  /** Facebook takes the verse's address and shows its picture; the visitor writes a message and presses Post there. */
  function shareToFacebook() {
    if (!card) return;
    const url = new URL(card.sharePath, window.location.origin).href;
    const opened = window.open("https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(url), "_blank");
    if (opened) opened.opener = null;
    else void share();
  }

  /** Instagram has no web address that starts a post, so a phone hands it the picture and a computer saves the picture. */
  async function sharePicture(target: "instagram" | "save") {
    if (!card) return;
    setActionMessage("");
    try {
      const file = await getPicture(card);
      if (canShareFile(file)) {
        if (target === "instagram") setActionMessage("Choose Instagram in the list.");
        try {
          await navigator.share({ files: [file] });
          setActionMessage("");
          return;
        } catch (error) {
          setActionMessage("");
          if (error instanceof DOMException && error.name === "AbortError") return;
        }
      }
      downloadFile(file);
      setActionMessage(target === "instagram" ? "Picture saved to your downloads. Open Instagram and choose it for your post." : "Picture saved to your downloads.");
    } catch { setActionMessage("The picture could not be created. Please try again, or share the link."); }
  }

  return (
    <section ref={root} className={`${styles.section} ${fonts}`} aria-labelledby="new-year-title" data-playing={playing} data-envelope={envelope} data-intro={intro} data-revealed={Boolean(card)}>
      {envelope === "closed" && <NewYearEnvelope onOpened={() => openCard("opened")} onSkip={() => openCard("skipped")} />}
      <div className={styles.backdrop} aria-hidden="true"><Scene /></div>
      <Fireworks className={styles.fireworks} playing={playing} celebrate={celebrate} />
      <header className={styles.top}>
        <Link className={styles.back} href="/bible"><span aria-hidden="true">‹</span> Bible</Link>
        <button type="button" className={styles.motion} onClick={() => { setMotionChoice(!playing); setIntro(false); }}>{playing ? "Stop fireworks" : "Play fireworks"}</button>
      </header>
      <div className={styles.card} data-revealed={Boolean(card)}>
        <h1 key={envelope === "skipped" ? "now" : "timed"} id="new-year-title" className={styles.title}><span className={styles.year}>{NEW_YEAR}</span> <span className={styles.greeting}>Happy New Year</span> <span className={styles.zomi}>(<span lang="ctd">{ZOMI_GREETING}</span>)</span><i className={styles.pen} aria-hidden="true" /></h1>
        <div className={styles.content} aria-busy={busy} aria-live="polite">
          {problem && <StatusNotice className={styles.notice} compact problem={problem} onRetry={() => { const selection = lastSelection.current; if (selection) void receive(selection); }} />}
          {card ? <div className={styles.reveal} key={card.selection.reference.id}>
            <div className={styles.passages}>
              <h2 className={styles.reference}>{referenceNames(card).map((label, index) => <Fragment key={label}>{index > 0 && " · "}<span>{label}</span></Fragment>)}</h2>
              {card.passages.map(passage => <article className={styles.passage} key={passage.language}>
                <blockquote className={styles.verse} lang={LANG_TAGS[passage.language]}>{passage.text}</blockquote>
                <Link className={styles.edition} href={passage.bibleUrl} aria-label={`${LANGUAGE_LABELS[passage.language]} · ${passage.version.abbreviation}: read ${passage.label} in the Bible`}>
                  {LANGUAGE_LABELS[passage.language]} · {passage.version.abbreviation}
                </Link>
              </article>)}
            </div>
            {card.missing.length > 0 && <p className={styles.note}>{card.missing.map(language => LANGUAGE_LABELS[language]).join(", ")} {card.missing.length === 1 ? "edition is" : "editions are"} unavailable for this verse. <button type="button" className={styles.textButton} disabled={busy} onClick={() => void receive(card.selection)}>Retry</button></p>}
            <details className={styles.details}>
              <summary>{card.passages.map(passage => <span key={passage.language}>{shortCredit(passage.version)}</span>)}<b>Full credits</b></summary>
              {card.passages.map(passage => <p key={passage.language}>{passage.version.name}{passage.version.copyright && <> · {passage.version.copyright}</>}</p>)}
              {card.passages.some(passage => !canExportText(passage.version)) && <p>The picture shows full text only for editions free to copy, and names the others. The link opens every verse.</p>}
            </details>
          </div> : !problem && (busy ? <p className={styles.wish}>Finding your verse…</p> : <>
            <p className={styles.wish} lang="ctd">{ZOMI_WISH}</p>
            <p className={styles.wishEnglish}>{ENGLISH_WISH}</p>
          </>)}
        </div>
        <div className={styles.actions} data-revealed={Boolean(card)}>
          {actionMessage && <p role="status" className={styles.note}>{actionMessage}</p>}
          {manualLink && card && <label className={styles.linkLabel}>Shareable link<input readOnly value={typeof window === "undefined" ? card.sharePath : new URL(card.sharePath, window.location.origin).href} onFocus={event => event.currentTarget.select()} /></label>}
          {card ? <>
            <button type="button" className={styles.facebook} disabled={busy} onClick={shareToFacebook}><IconFacebook /> Facebook</button>
            <button type="button" className={styles.instagram} disabled={busy} onClick={() => void sharePicture("instagram")}><IconInstagram /> Instagram</button>
            <div className={styles.more}>
              <button type="button" className={styles.textButton} disabled={busy} onClick={() => void share()}>Share link</button>
              <button type="button" className={styles.textButton} disabled={busy} onClick={() => void sharePicture("save")}>Save picture</button>
              <button type="button" className={styles.textButton} disabled={busy} onClick={receiveAnother}>Another verse</button>
            </div>
          </> : <button type="button" className={styles.primary} disabled={busy} onClick={receiveAnother}>{busy ? "Finding your verse…" : "Receive your verse"}</button>}
        </div>
      </div>
    </section>
  );
}
