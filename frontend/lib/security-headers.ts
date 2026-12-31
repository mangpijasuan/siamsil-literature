/**
 * Security headers for every public response (pages, images, scripts, Church Hub). They are set by Next.js itself, because
 * production runs on Coolify, where vercel.json has no effect.
 *
 * The owner's Studio and its API are left out: proxy.ts gives them stricter headers of their own.
 *
 * The policy limits framing, plugins, <base> and form targets. It does not limit scripts yet: public pages are built ahead of
 * time, so Next.js's inline scripts cannot carry a per-request nonce (docs/ENGINEERING_GUIDE.md, "Security").
 */
export const PUBLIC_HEADERS_SOURCE = "/((?!studio(?:/|$)|api/v1/owner(?:/|$)).*)";

export const PUBLIC_HEADERS: { key: string; value: string }[] = [
  { key: "Content-Security-Policy", value: "base-uri 'self'; form-action 'self'; frame-ancestors 'self'; object-src 'none'" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];
