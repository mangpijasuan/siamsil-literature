import { GREETING_PATH, SHEET, YEAR_PATH } from "@/lib/new-year-lettering";
import styles from "./NewYearOpening.module.css";

/** The greeting writes itself in gold before the card appears. Movement is all in the stylesheet, so it starts with the first
 * paint and is never shown to people who ask their device for less motion. A tap skips it. */
export default function NewYearOpening({ onDone }: { onDone: () => void }) {
  return (
    <div className={styles.night} aria-hidden="true" onClick={onDone} onAnimationEnd={event => { if (event.target === event.currentTarget) onDone(); }}>
      <div className={styles.sheet}>
        <svg viewBox={SHEET} className={styles.greeting}>
          <defs>
            <linearGradient id="ny-gold" gradientUnits="userSpaceOnUse" x1="0" y1="420" x2="1229" y2="100">
              {[["0", "#b8741f"], [".12", "#ffe9ae"], [".24", "#d99a3c"], [".42", "#b06a22"], [".56", "#f3c66f"], [".66", "#fff0c2"], [".78", "#c98630"], ["1", "#ffdf94"]].map(([offset, color]) => <stop key={offset} offset={offset} stopColor={color} />)}
            </linearGradient>
            <linearGradient id="ny-blue"><stop stopColor="#1f49c9" /><stop offset=".5" stopColor="#5d8bff" /><stop offset="1" stopColor="#1f49c9" /></linearGradient>
          </defs>
          <path fill="url(#ny-gold)" d={GREETING_PATH} />
        </svg>
        <svg viewBox={SHEET} className={styles.over}><path fill="url(#ny-blue)" d="M44 172C250 84 500 50 800 70C520 74 270 108 44 172z" /></svg>
        <svg viewBox={SHEET} className={styles.under}><path fill="url(#ny-gold)" d="M236 470C480 424 800 404 1192 424C1204 426 1204 436 1192 436C800 422 490 444 246 486C234 488 226 473 236 470z" /></svg>
        <svg viewBox={SHEET} className={styles.year}><path fill="url(#ny-gold)" d={YEAR_PATH} /></svg>
        <svg viewBox={SHEET} className={styles.last}><path fill="url(#ny-gold)" d="M430 668C610 634 800 622 1030 630C810 634 620 650 440 684C428 686 420 671 430 668z" /></svg>
        <i className={styles.spark} />
      </div>
      {Array.from({ length: 16 }, (_, index) => <i key={index} className={styles.glint} style={{ left: 6 + (index * 37) % 88 + "%", top: 24 + (index * 23) % 52 + "%", animationDelay: .5 + (index * .37) % 2.6 + "s" }} />)}
    </div>
  );
}
