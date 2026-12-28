"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { LearningEntry } from "@/lib/api";
import PageBand from "@/components/PageBand";
import StatusNotice from "@/components/StatusNotice";
import { IconAcademic, IconBook, IconLibrary, IconMusic, IconQuote, IconTranslate } from "@/components/Icons";
import type { Problem } from "@/lib/problems";
import styles from "./LearningClient.module.css";

type Props = { groups: Record<string, LearningEntry[]>; error: Problem | null };

const CATEGORIES = [
  { key: "Alphabet", Icon: IconQuote, label: "Alphabet", desc: "Letters & tones" },
  { key: "Phrases", Icon: IconTranslate, label: "Phrases", desc: "Common expressions" },
  { key: "Grammar", Icon: IconBook, label: "Grammar", desc: "Verb tones & sentences" },
  { key: "Songs", Icon: IconMusic, label: "Songs & Hymns", desc: "Traditional Zomi songs" },
];

function readNonNegativeInt(raw: string | null): number {
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
}

export default function LearningClient({ groups, error }: Props) {
  const [streak, setStreak] = useState(0);
  const [xp, setXp] = useState(0);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      try {
        setStreak(readNonNegativeInt(window.localStorage.getItem("siamsil_streak")));
        setXp(readNonNegativeInt(window.localStorage.getItem("siamsil_xp")));
      } catch {
        // Storage may be disabled in private browsing contexts.
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const allCategories = Object.keys(groups);
  const activeGroup = activeCategory ? (groups[activeCategory] ?? []) : [];
  const xpMax = 500;
  const clampedXp = Math.min(Math.max(xp, 0), xpMax);
  const xpPct = Math.min(Math.max((clampedXp / xpMax) * 100, 0), 100);

  return (
    <>
      <PageBand
        kicker="Siamsil Learning"
        title="Learning Hub"
        intro="Practise everyday phrases reviewed by Zomi teachers, and prepare for the citizenship test."
      />
      <div className={styles.page}>
        <div className={styles.topGrid}>
          <section className={styles.card} aria-labelledby="learning-progress-heading">
            <div className={styles.progressHead}>
              <h2 id="learning-progress-heading">Your progress</h2>
              <span className={styles.progressIcon} aria-hidden="true"><IconAcademic size={20} /></span>
            </div>
            <div className={styles.meter}>
              <div className={styles.streak}>
                <div className={styles.streakValue}>{streak}</div>
                <div className={styles.streakLabel}>Day Streak</div>
              </div>
              <div className={styles.divider} aria-hidden="true" />
              <div className={styles.xp}>
                <div className={styles.xpRow}>
                  <span>Daily XP</span>
                  <span className={styles.xpValue}>{xp} / {xpMax}</span>
                </div>
                <div
                  className={styles.barTrack}
                  role="progressbar"
                  aria-label="Daily XP progress"
                  aria-valuenow={clampedXp}
                  aria-valuemin={0}
                  aria-valuemax={xpMax}
                >
                  <div className={styles.barFill} style={{ width: `${xpPct}%` }} />
                </div>
              </div>
            </div>
          </section>

          <section className={styles.card} aria-labelledby="learning-continue-heading">
            <div className={styles.continueEyebrow}>Continue Learning</div>
            <div className={styles.continueBody}>
              <span className={styles.featureIcon} aria-hidden="true"><IconBook size={22} /></span>
              <div>
                <h3 id="learning-continue-heading">Reviewed phrases</h3>
                <p>Only teacher-checked daily-use items are published.</p>
              </div>
            </div>
          </section>
        </div>

        {error && <StatusNotice problem={error} compact />}

        <Link href="/learning/courses" className={styles.banner}>
          <span className={styles.bannerCopy}>
            <span className={styles.bannerTitle}>Courses and learning collections</span>
            <span className={styles.bannerDesc}>Explore Zomi learning and citizenship practice.</span>
          </span>
          <span className={styles.bannerAction}>Browse →</span>
        </Link>

        {activeCategory ? (
          <>
            <div className={styles.sectionHead}>
              <h2>{activeCategory}</h2>
              <button type="button" onClick={() => setActiveCategory(null)} className={styles.backButton}>
                ← Back
              </button>
            </div>
            {activeGroup.length === 0 ? (
              <StatusNotice tone="empty" title="No phrases yet">
                No reviewed phrases are loaded in {activeCategory} right now.
              </StatusNotice>
            ) : (
              <div className={styles.phraseList}>
                {activeGroup.map((entry) => (
                  <article key={entry.id} className={styles.phraseCard}>
                    <div className={styles.phraseCol}>
                      {entry.sub_category && <div className={styles.phraseTag}>{entry.sub_category}</div>}
                      <p className={styles.phraseText}>{entry.english}</p>
                    </div>
                    <div className={`${styles.phraseCol} ${styles.phraseColTarget}`}>
                      <p lang="ctd" className={styles.phraseText}>{entry.zomi}</p>
                      {entry.notes && <p className={styles.phraseNotes}>{entry.notes}</p>}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <div className={styles.sectionHead}>
              <h2>Categories</h2>
            </div>

            <Link href="/learning/citizenship" className={styles.banner}>
              <span className={styles.bannerMain}>
                <span className={styles.featureIcon} aria-hidden="true"><IconAcademic size={22} /></span>
                <span className={styles.bannerCopy}>
                  <span className={styles.bannerKicker}>10-question preview</span>
                  <span className={styles.bannerTitle}>U.S. Citizenship Test</span>
                  <span className={styles.bannerDesc}>Study government, history, rights, and responsibilities.</span>
                </span>
              </span>
              <span className={styles.bannerAction}>Start →</span>
            </Link>

            <div className={styles.grid}>
              {CATEGORIES.map((cat) => {
                const count = (groups[cat.key] ?? []).length;
                return (
                  <button
                    type="button"
                    key={cat.key}
                    className={styles.catCard}
                    onClick={() => setActiveCategory(cat.key)}
                  >
                    <span className={styles.catIcon} aria-hidden="true"><cat.Icon size={22} /></span>
                    <span className={styles.catTitle}>{cat.label}</span>
                    <span className={styles.catMeta}>{count > 0 ? `${count} phrases` : cat.desc}</span>
                  </button>
                );
              })}

              {allCategories.filter((k) => !CATEGORIES.find((c) => c.key === k)).map((cat) => (
                <button
                  type="button"
                  key={cat}
                  className={styles.catCard}
                  onClick={() => setActiveCategory(cat)}
                >
                  <span className={styles.catIcon} aria-hidden="true"><IconLibrary size={22} /></span>
                  <span className={styles.catTitle}>{cat}</span>
                  <span className={styles.catMeta}>{groups[cat].length} phrases</span>
                </button>
              ))}

              <div className={`${styles.card} ${styles.spanFull} ${styles.plannedRow}`}>
                <span className={styles.featureIcon} aria-hidden="true"><IconLibrary size={22} /></span>
                <div>
                  <h3>Zomi History & Culture</h3>
                  <p>Stories, proverbs, and heritage</p>
                </div>
                <span className={styles.plannedPill}>Planned</span>
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
