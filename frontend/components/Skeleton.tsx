// Placeholder shapes shown while content loads, so the layout doesn't jump when it arrives.
// Screen readers hear one "Loading …" message; the shapes themselves are hidden from them.

type Props = { label?: string; lines?: number; cards?: number; title?: boolean; className?: string };

const WIDTHS = ["92%", "78%", "86%", "64%", "88%", "72%"];

export default function Skeleton({ label = "Loading", lines = 3, cards = 0, title = true, className }: Props) {
  return (
    <div className={`skeleton${className ? ` ${className}` : ""}`} role="status" aria-live="polite">
      <span className="sr-only">{label}…</span>
      <div aria-hidden="true">
        {title ? <span className="skeleton-block skeleton-title" /> : null}
        {Array.from({ length: lines }, (_, i) => <span key={i} className="skeleton-block skeleton-line" style={{ width: WIDTHS[i % WIDTHS.length] }} />)}
        {cards > 0 ? (
          <div className="skeleton-cards">
            {Array.from({ length: cards }, (_, i) => <span key={i} className="skeleton-block skeleton-card" />)}
          </div>
        ) : null}
      </div>
    </div>
  );
}
