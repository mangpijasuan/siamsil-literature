import Image from "next/image";

// Literature uses its books-and-quill image; the parent Siamsil S mark is for the Studio. The S has two colors, so each surface
// gets its own file (white and gold on dark, navy and gold on light) instead of a CSS filter. "auto" follows the theme.
const EMBLEM = { white: "/siamsil-s-emblem-reversed.svg", navy: "/siamsil-s-emblem.svg" };

function SiamsilEmblem({ tone, className = "" }: { tone: "white" | "navy"; className?: string }) {
  return <Image className={`literature-emblem siamsil-emblem ${className}`.trim()} src={EMBLEM[tone]} alt="" width={24} height={24} priority unoptimized />;
}

export default function BrandWordmark({ variant = "white", label = "Siamsil Literature", emblem = true, literatureLogo = false }: { variant?: "white" | "navy" | "auto"; label?: string; emblem?: boolean; literatureLogo?: boolean }) {
  return (
    <span className={`brand-lockup literature-lockup literature-lockup-${variant}`}>
      {emblem && literatureLogo ? <Image className="literature-emblem literature-books-logo" src="/logo-books-quill-192.png" alt="" width={142} height={192} priority unoptimized /> : null}
      {emblem && !literatureLogo && variant !== "auto" ? <SiamsilEmblem tone={variant} /> : null}
      {emblem && !literatureLogo && variant === "auto" ? <><SiamsilEmblem tone="navy" className="siamsil-emblem-light" /><SiamsilEmblem tone="white" className="siamsil-emblem-dark" /></> : null}
      {literatureLogo && label === "Siamsil Literature" ? (
        <span className="literature-stacked-wordmark" role="img" aria-label={label}>
          <span className="literature-siamsil-text" aria-hidden="true">Siamsil</span>
          {/* One letter per span, spread edge to edge so "Literature" is exactly as wide as "Siamsil". */}
          <span className="literature-stacked-subtitle" aria-hidden="true">{"Literature".split("").map((c, i) => <span key={i}>{c}</span>)}</span>
        </span>
      ) : <span className="literature-wordmark">{label}</span>}
    </span>
  );
}
