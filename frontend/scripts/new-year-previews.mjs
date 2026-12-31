// Makes the picture Facebook and other apps show for each New Year verse link (public/new-year/<verse>.jpg, 1200 x 630).
//
//   npm run build && npx next start -p 3002, then: node scripts/new-year-previews.mjs
//
// Text comes from the World English Bible (public domain, cleared for redistribution) through the public API.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { chromium } from "playwright-core";

const BASE = process.env.BASE ?? "http://127.0.0.1:3002";
const API = (process.env.SIAMSIL_API_URL ?? "https://api.siamsil.org") + "/api/v1/bible/versions/web";
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const get = async (path) => { const response = await fetch(API + path); if (!response.ok) throw new Error(`${path}: ${response.status}`); return response.json(); };
const load = (path) => import("data:text/javascript," + encodeURIComponent(stripTypeScriptTypes(read(path))));

const { NEW_YEAR, REFERENCES } = await load("../lib/new-year-verse.ts");
const drawing = stripTypeScriptTypes(read("../lib/new-year-picture.ts")).replace(/^export /gm, "");
const { books } = await get("/books");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const page = await browser.newPage({ bypassCSP: true });
await page.goto(BASE + "/bible/new-year");
mkdirSync(new URL("../public/new-year/", import.meta.url), { recursive: true });
for (const item of REFERENCES) {
  const book = books.find((entry) => entry.code === item.code);
  const { verses } = await get(`/chapter?book_id=${book.book_id}&chapter=${item.chapter}`);
  const text = { year: NEW_YEAR, reference: `${book.name} ${item.chapter}:${item.verse}`, verse: verses.find((row) => row.verse === item.verse).text, credit: "World English Bible · siamsil.org", invitation: "", link: "" };
  const data = await page.evaluate(async ({ drawing, text }) => {
    await document.fonts.ready;
    const canvas = document.createElement("canvas");
    new Function("canvas", "text", "serif", drawing + "\ndrawPicture(canvas, 1200, 630, text, serif);")(canvas, text, getComputedStyle(document.documentElement).getPropertyValue("--font-playfair") + ", Georgia, serif");
    return { url: canvas.toDataURL("image/jpeg", 0.85), height: canvas.height };
  }, { drawing, text });
  if (data.height !== 630) throw new Error(`${item.id} does not fit: ${data.height}px tall`);
  writeFileSync(new URL(`../public/new-year/${item.id}.jpg`, import.meta.url), Buffer.from(data.url.split(",")[1], "base64"));
  console.log(item.id);
}
await browser.close();
