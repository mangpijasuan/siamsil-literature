import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
import { PUBLIC_HEADERS, PUBLIC_HEADERS_SOURCE } from "./lib/security-headers";
import { shortAddressRedirects } from "./lib/short-addresses";

// Rewrites are resolved at build time, so SIAMSIL_API_URL must be set in the build environment.
const backendUrl =
  process.env.SIAMSIL_API_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://127.0.0.1:8001";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  devIndicators: false,
  poweredByHeader: false,
  turbopack: {
    root: import.meta.dirname,
  },
  // Later entries win for the same header, so the service worker keeps its own stricter policy.
  // The service worker must always be checked for updates, and may only run Siamsil's own scripts.
  async headers() {
    return [
      { source: PUBLIC_HEADERS_SOURCE, headers: PUBLIC_HEADERS },
      {
        source: "/:file(sw.js|sw-rules.js)",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
      {
        source: "/church-manager/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
  async redirects() {
    return [
      ...shortAddressRedirects(),
      // Services moved onto the company page.
      { source: "/services", destination: "/#services", permanent: false },
      // Old paths → SEO-friendly URLs
      { source: "/dictionary", destination: "/zomidictionary", permanent: true },
      { source: "/dictionary/:path*", destination: "/zomidictionary/:path*", permanent: true },
      { source: "/translate", destination: "/zomitranslate", permanent: true },
      { source: "/translate/:path*", destination: "/zomitranslate/:path*", permanent: true },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/health",
        destination: `${backendUrl}/health`,
      },
      {
        source: "/api/:path*",
        destination: `${backendUrl}/api/:path*`,
      },
    ];
  },
};

export default function config(phase: string): NextConfig {
  if (phase === PHASE_DEVELOPMENT_SERVER) {
    initOpenNextCloudflareForDev();
  }
  return nextConfig;
}
