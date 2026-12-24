import type { MetadataRoute } from "next";
import { SITE_DESCRIPTION } from "@/lib/site";

// Makes Siamsil installable ("Add to Home Screen"). Opens like an app, in the deep-navy header colour.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Siamsil Literature",
    short_name: "Siamsil",
    description: SITE_DESCRIPTION,
    id: "/",
    start_url: "/literature",
    scope: "/",
    display: "standalone",
    background_color: "#0f1a2b",
    theme_color: "#0f1a2b",
    lang: "en",
    categories: ["books", "education", "reference"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Dictionary", url: "/zomidictionary", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Bible", url: "/bible", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "My Workspace", url: "/workspace", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
