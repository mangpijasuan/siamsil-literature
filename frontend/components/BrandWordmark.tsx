import Image from "next/image";

// Literature uses its books-and-quill image; the parent Siamsil emblem remains available for Studio.
export default function BrandWordmark({ variant = "white", label = "Siamsil Literature", emblem = true, literatureLogo = false }: { variant?: "white" | "navy" | "auto"; label?: string; emblem?: boolean; literatureLogo?: boolean }) {
  return (
    <span className={`brand-lockup literature-lockup literature-lockup-${variant}`}>
      {emblem ? <Image className={literatureLogo ? "literature-emblem literature-books-logo" : "literature-emblem"} src={literatureLogo ? "/literature-books-quill-transparent.png" : "/siamsil-s-emblem.svg"} alt="" width={literatureLogo ? 46 : 24} height={literatureLogo ? 36 : 24} priority unoptimized /> : null}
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
