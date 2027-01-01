import { NEW_YEAR, ZOMI_GREETING } from "@/lib/new-year-verse";
import styles from "./NewYearEnvelope.module.css";

/** The card arrives in an envelope that opens by itself. Movement is all in the stylesheet, so it starts with the first paint
 * and is never shown to people who ask their device for less motion. A tap skips it. */
export default function NewYearEnvelope({ onOpened, onSkip }: { onOpened: () => void; onSkip: () => void }) {
  return (
    <div className={styles.night} aria-hidden="true" onClick={onSkip} onAnimationEnd={event => { if (event.target === event.currentTarget) onOpened(); }}>
      <div className={styles.envelope}>
        <div className={styles.back} />
        <div className={styles.flap}><span className={styles.lining} /><span className={styles.paper} /></div>
        <div className={styles.letter}><b>{NEW_YEAR}</b><span lang="ctd">{ZOMI_GREETING}</span></div>
        <div className={styles.sides} />
        <div className={styles.pocket} />
        <div className={styles.seal}><span>{NEW_YEAR}</span></div>
      </div>
    </div>
  );
}
