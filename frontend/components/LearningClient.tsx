"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { LearningEntry } from "@/lib/api";
import PageBand from "@/components/PageBand";
import StatusNotice from "@/components/StatusNotice";
import { IconAcademic, IconBook, IconLibrary, IconMusic, IconQuote, IconTranslate } from "@/components/Icons";
import type { Problem } from "@/lib/problems";

type Props = { groups: Record<string, LearningEntry[]>; error: Problem | null };

const CATEGORIES = [
  { key: "Alphabet",    Icon: IconQuote,     label: "Alphabet",       desc: "Letters & tones" },
  { key: "Phrases",     Icon: IconTranslate, label: "Phrases",        desc: "Common expressions" },
  { key: "Grammar",     Icon: IconBook,      label: "Grammar",        desc: "Verb tones & sentences" },
  { key: "Songs",       Icon: IconMusic,     label: "Songs & Hymns",  desc: "Traditional Zomi songs" },
];

export default function LearningClient({ groups, error }: Props) {
  const [streak, setStreak] = useState(0);
  const [xp, setXp] = useState(0);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      try {
        setStreak(Number(window.localStorage.getItem("siamsil_streak") ?? 0));
        setXp(Number(window.localStorage.getItem("siamsil_xp") ?? 0));
      } catch {
        // Storage may be disabled in private browsing contexts.
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const allCategories = Object.keys(groups);
  const activeGroup = activeCategory ? (groups[activeCategory] ?? []) : [];
  const xpMax = 500;
  const xpPct = Math.min((xp / xpMax) * 100, 100);

  return (
    <>
    <PageBand kicker="Siamsil Learning" title="Learning Hub" intro="Practise everyday phrases reviewed by Zomi teachers, and prepare for the citizenship test." />
    <div className="learning-page">
      {/* ── Progress (the page title is in the band above) ── */}
      <section className="page-header learning-header" aria-label="Your progress">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18 }}>
          <h2 className="font-playfair" style={{ color: "var(--ds-ink)", fontSize: 20, fontWeight: 700, margin: 0 }}>Your progress</h2>
          <IconAcademic size={20} />
        </div>

        {/* Streak + XP */}
        <div style={{ background: "var(--ds-surface-2)", borderRadius: 12, padding: "12px 14px", display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{ textAlign: "center" }}>
            <div className="font-playfair" style={{ color: "var(--ds-gold-ink)", fontSize: 22, fontWeight: 700 }}>{streak}</div>
            <div style={{ color: "var(--ds-ink-2)", fontSize: 11, fontWeight: 600, letterSpacing: "0.1em", textTransform: "uppercase" }}>Day Streak</div>
          </div>
          <div style={{ width: 1, height: 36, background: "var(--ds-line)" }} />
          <div style={{ flex: 1 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5 }}>
              <span style={{ color: "var(--ds-ink-2)", fontSize: 12 }}>Daily XP</span>
              <span style={{ color: "var(--ds-gold-ink)", fontSize: 12, fontWeight: 700 }}>{xp} / {xpMax}</span>
            </div>
            <div className="progress-bar-bg">
              <div className="progress-bar-fill" style={{ width: `${xpPct}%` }} />
            </div>
          </div>
        </div>
      </section>

      {/* ── Continue card ── */}
      <div style={{ margin: "-18px 16px 12px", background: "var(--ds-surface)", borderRadius: 16, padding: 16, border: "1px solid var(--ds-line)" }}>
        <div className="gold-label" style={{ marginBottom: 8 }}>Continue Learning</div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span aria-hidden="true" style={{ display: "inline-flex", color: "var(--ds-ink)" }}><IconBook size={28} /></span>
          <div style={{ flex: 1 }}>
            <h3 className="font-playfair" style={{ color: "var(--ds-ink)", fontSize: 16, fontWeight: 700, margin: "0 0 3px" }}>Reviewed phrases</h3>
            <div style={{ color: "var(--ds-ink-2)", fontSize: 12 }}>Only teacher-checked daily-use items are published</div>
          </div>
        </div>
      </div>

      {error && <div style={{ padding: "0 16px" }}><StatusNotice problem={error} compact /></div>}

      <div style={{ padding: "0 16px 12px" }}>
        <Link href="/learning/courses" className="citizenship-learning-card">
          <span className="citizenship-learning-copy">
            <strong className="citizenship-learning-title">Courses and learning collections</strong>
            <span className="citizenship-learning-desc">Explore Zomi learning and citizenship practice.</span>
          </span>
          <span className="citizenship-learning-action">Browse →</span>
        </Link>
      </div>

      {/* ── Category view ── */}
      {activeCategory ? (
        <>
          <div className="section-header">
            <h2 className="section-title" style={{ margin: 0 }}>{activeCategory}</h2>
            <button type="button" onClick={() => setActiveCategory(null)} className="section-link" style={{ background: "none", border: "none" }}>← Back</button>
          </div>
          <div style={{ padding: "0 16px", display: "flex", flexDirection: "column", gap: 8 }}>
            {activeGroup.map(entry => (
              <div key={entry.id} style={{ background: "var(--surface)", borderRadius: 12, overflow: "hidden", display: "grid", gridTemplateColumns: "1fr 1fr" }}>
                <div style={{ padding: "12px 14px", borderRight: "1px solid var(--gray2)" }}>
                  {entry.sub_category && <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--gray)", marginBottom: 4 }}>{entry.sub_category}</div>}
                  <p style={{ fontSize: 14, lineHeight: 1.5, color: "var(--ds-ink)", margin: 0 }}>{entry.english}</p>
                </div>
                <div style={{ padding: "12px 14px", background: "rgba(171, 171, 171, 0.06)" }}>
                  <p lang="ctd" style={{ fontSize: 14, lineHeight: 1.5, color: "var(--ds-ink)", margin: 0 }}>{entry.zomi}</p>
                  {entry.notes && <p style={{ fontSize: 12, color: "var(--gray)", marginTop: 4 }}>{entry.notes}</p>}
                </div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="section-header">
            <h2 className="section-title" style={{ margin: 0 }}>Categories</h2>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, padding: "0 16px" }}>
            <Link href="/learning/citizenship" className="citizenship-learning-card">
              <span className="citizenship-learning-flag" aria-hidden="true" style={{ color: "var(--ds-ink)" }}><IconAcademic size={22} /></span>
              <span className="citizenship-learning-copy">
                <span className="gold-label">10-question preview</span>
                <span className="font-playfair citizenship-learning-title">U.S. Citizenship Test</span>
                <span className="citizenship-learning-desc">Study government, history, rights, and responsibilities.</span>
              </span>
              <span className="citizenship-learning-action">Start →</span>
            </Link>

            {CATEGORIES.map(cat => {
              const count = (groups[cat.key] ?? []).length;
              return (
                <button type="button" key={cat.key} className="cat-card" style={{ textAlign: "left", background: "var(--surface)", border: "1px solid var(--gray2)", cursor: "pointer" }} onClick={() => setActiveCategory(cat.key)}>
                  <div style={{ marginBottom: 8, color: "var(--ds-ink)" }}><cat.Icon size={22} /></div>
                  <div className="font-playfair" style={{ fontSize: 14, fontWeight: 700, color: "var(--ds-ink)", marginBottom: 3 }}>{cat.label}</div>
                  <div style={{ fontSize: 12, color: "var(--gray)" }}>{count > 0 ? `${count} phrases` : cat.desc}</div>
                </button>
              );
            })}

            {/* API categories */}
            {allCategories.filter(k => !CATEGORIES.find(c => c.key === k)).map(cat => (
              <button type="button" key={cat} className="cat-card" style={{ textAlign: "left", background: "var(--surface)", border: "1px solid var(--gray2)", cursor: "pointer" }} onClick={() => setActiveCategory(cat)}>
                <div style={{ marginBottom: 8, color: "var(--ds-ink)" }}><IconLibrary size={22} /></div>
                <div className="font-playfair" style={{ fontSize: 14, fontWeight: 700, color: "var(--ds-ink)", marginBottom: 3 }}>{cat}</div>
                <div style={{ fontSize: 12, color: "var(--gray)" }}>{groups[cat].length} phrases</div>
              </button>
            ))}

            {/* Coming soon */}
            <div style={{ gridColumn: "span 2", background: "var(--ds-surface)", borderRadius: 14, padding: 14, display: "flex", alignItems: "center", gap: 14 }}>
              <span aria-hidden="true" style={{ display: "inline-flex", color: "var(--ds-ink)" }}><IconLibrary size={24} /></span>
              <div>
                <h3 className="font-playfair" style={{ fontSize: 15, fontWeight: 700, color: "var(--ds-ink)", margin: "0 0 3px" }}>Zomi History & Culture</h3>
                <div style={{ fontSize: 12, color: "var(--ds-ink-2)" }}>Stories, proverbs, and heritage</div>
              </div>
              <div style={{ marginLeft: "auto", background: "var(--ds-surface-2)", padding: "6px 12px", borderRadius: 20, fontSize: 12, color: "var(--ds-gold-ink)", fontWeight: 600 }}>Planned</div>
            </div>
          </div>
        </>
      )}

      <div className="screen-pad" />
    </div>
    </>
  );
}
