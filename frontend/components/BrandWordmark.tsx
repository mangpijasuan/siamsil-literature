import Image from "next/image";

// Literature's division lockup: the existing four-part S emblem at a reduced scale,
// paired with the editorial serif used throughout the Literature platform.
// The parent Siamsil Technologies wordmark remains a separate brand asset.
export default function BrandWordmark({ variant = "white", label = "Siamsil Literature", emblem = true }: { variant?: "white" | "navy" | "auto"; label?: string; emblem?: boolean }) {
  return (
    <span className={`brand-lockup literature-lockup literature-lockup-${variant}`}>
      {emblem ? <Image className="literature-emblem" src="/siamsil-s-emblem.svg" alt="" width={24} height={24} priority unoptimized /> : null}
      <span className="literature-wordmark">{label}</span>
    </span>
  );
}
