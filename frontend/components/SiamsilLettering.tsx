/**
 * The word SIAMSIL in Siamsil Technologies' own lettering: even strokes, rounded A and M, and a small cut where the bar
 * meets the stem. Drawn for Siamsil as plain strokes, so it needs no font file or font licence. It takes the text color.
 */
export default function SiamsilLettering({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 559 100" fill="none" stroke="currentColor" strokeWidth="15.5" aria-hidden="true" focusable="false">
    <path d="M67 7.75H28.88A21.12 21.12 0 0 0 28.88 50H41.12A21.12 21.12 0 0 1 41.12 92.25H3M97.75 0V100M133.25 100V38.75A31 31 0 0 1 164.25 7.75H170.75A31 31 0 0 1 201.75 38.75V100M146.0 64H201.75M237.25 20.5V100M229.5 7.75H269.5A25 25 0 0 1 294.5 32.75V100M294.5 32.75A25 25 0 0 1 319.5 7.75H326.75A25 25 0 0 1 351.75 32.75V100M446.5 7.75H408.38A21.12 21.12 0 0 0 408.38 50H420.62A21.12 21.12 0 0 1 420.62 92.25H382.5M477.25 0V100M512.75 0V92.25H559.0" />
  </svg>;
}
