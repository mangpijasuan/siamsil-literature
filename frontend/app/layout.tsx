import type { Metadata, Viewport } from "next";
import { Google_Sans, Inter, JetBrains_Mono, Playfair_Display } from "next/font/google";
import { AppearanceSync } from "@/components/AppearanceSelect";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";
import { APPEARANCE_BOOT_SCRIPT } from "@/lib/appearance";
import { PREFERENCES_BOOT_SCRIPT } from "@/lib/bible/preferences";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";
import "./globals.css";
import "./siamsil-theme.css";
import "./siamsil-design.css";
import "./literature.css";
import "./monochrome.css";
import "./navigation.css";
import "./states.css";
import "./command-bar.css";
import "./tab-bar.css";
import "./calm.css";
import "./offline.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

// Used on Siamsil Translate only. Not preloaded, so other pages never download it.
const googleSans = Google_Sans({
  subsets: ["latin", "latin-ext"],
  variable: "--font-google-sans",
  display: "swap",
  preload: false,
});

// Code samples, language codes and figures on the home page. Not preloaded, so pages without them never download it.
const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
  preload: false,
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
  weight: ["400", "600", "700"],
});

export const viewport: Viewport = {
  colorScheme: "light",
  // Phone browser bar matches the deep-navy header in both themes.
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#0f1a2b" }, { media: "(prefers-color-scheme: dark)", color: "#0f1a2b" }],
};

export const metadata: Metadata = {
  title: {
    default: "Siamsil Literature — Language, books and knowledge",
    template: "%s | Siamsil",
  },
  description: SITE_DESCRIPTION,
  // Absolute links (canonical, social previews) need the public address; see lib/site.ts.
  ...(SITE_URL ? { metadataBase: new URL(SITE_URL) } : {}),
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: "Siamsil Literature — Language, books and knowledge",
    description: SITE_DESCRIPTION,
    ...(SITE_URL ? { images: [{ url: "/logo-og.png", alt: "Siamsil Literature" }] } : {}),
  },
  twitter: { card: "summary", title: "Siamsil Literature — Language, books and knowledge", description: SITE_DESCRIPTION },
  keywords: [
    "Siamsil",
    "Zomi Dictionary",
    "Zomi Translate",
    "Zomi language",
    "Zomi Bible",
  ],
  icons: {
    icon: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }, { url: "/logo.png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  // Installed on an iPhone home screen, Siamsil opens like an app, under a dark status bar.
  appleWebApp: { capable: true, title: "Siamsil", statusBarStyle: "black" },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${inter.variable} ${playfair.variable} ${googleSans.variable} ${jetbrainsMono.variable} h-full`} suppressHydrationWarning>
      <head>
        {/* Application appearance (Standard Light or Dark) applied while the page is parsed, before first paint, and before the
            Bible reading settings below, whose appearance follows it. Static script with no user input. */}
        <script id="app-appearance" dangerouslySetInnerHTML={{ __html: APPEARANCE_BOOT_SCRIPT }} />
        {/* Bible reading settings (theme, text size) applied while the page is parsed, before first paint.
            Static script with no user input; the root layout is not re-rendered on client navigation. */}
        <script id="bible-preferences" dangerouslySetInnerHTML={{ __html: PREFERENCES_BOOT_SCRIPT }} />
      </head>
      <body>
        <AppearanceSync />
        <ServiceWorkerRegister />
        {children}
      </body>
    </html>
  );
}
