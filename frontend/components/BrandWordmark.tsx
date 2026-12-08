import Image from "next/image";

// Literature uses its books-and-quill image; the parent Siamsil emblem remains available for Studio.
export default function BrandWordmark({ variant = "white", label = "Siamsil Literature", emblem = true, literatureLogo = false }: { variant?: "white" | "navy" | "auto"; label?: string; emblem?: boolean; literatureLogo?: boolean }) {
  return (
    <span className={`brand-lockup literature-lockup literature-lockup-${variant}`}>
      {emblem ? <Image className={literatureLogo ? "literature-emblem literature-books-logo" : "literature-emblem"} src={literatureLogo ? "/literature-books-quill-transparent.png" : "/siamsil-s-emblem.svg"} alt="" width={literatureLogo ? 46 : 24} height={literatureLogo ? 36 : 24} priority unoptimized /> : null}
      {literatureLogo && label === "Siamsil Literature" ? (
        <span className="literature-stacked-wordmark" role="img" aria-label={label}>
          <span className="literature-siamsil-mark" aria-hidden="true" />
          <span className="literature-stacked-subtitle" aria-hidden="true">Literature</span>
        </span>
      ) : <span className="literature-wordmark">{label}</span>}
    </span>
  );
}
