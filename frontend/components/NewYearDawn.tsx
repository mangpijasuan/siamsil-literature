import Image from "next/image";
import styles from "./NewYearDawn.module.css";

/** Sunrise over hills, drawn for this card. The hills are two pictures, so the mist can drift between them. */
export default function NewYearDawn() {
  return (
    <div className={styles.sky}>
      <span className={styles.rays} />
      <span className={styles.sun} />
      <Image className={styles.hills} src="/new-year/hills-far.svg" width={402} height={340} alt="" priority unoptimized />
      <span className={styles.mist} />
      <Image className={styles.hills} src="/new-year/hills-near.svg" width={402} height={340} alt="" priority unoptimized />
      <span className={styles.mist} data-low="true" />
      {[0, 1, 2, 3, 4].map(bird => <svg key={bird} className={styles.bird} viewBox="0 0 24 10" style={{ left: 16 + bird * 6 + "%", top: 61 + [2, 0, 1.4, 3, 4.4][bird] + "%", width: 15 - bird + "px" }}><path d="M1 3Q7 0 12 8Q17 0 23 3" /></svg>)}
      {Array.from({ length: 14 }, (_, index) => <i key={index} className={styles.mote} style={{ left: 5 + (index * 43) % 90 + "%", bottom: 4 + (index * 17) % 30 + "%", animationDelay: -index * 1.3 + "s", animationDuration: 9 + index % 5 + "s" }} />)}
    </div>
  );
}
