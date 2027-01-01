// Makes the picture Facebook and other apps show for each New Year verse link (public/new-year/<verse>.jpg, 1200 x 630).
//
//   npm run build && npx next start -p 3002, then: node scripts/new-year-previews.mjs
//
// The words are the project owner's Zomi wish and the plain verse reference. No Bible edition's text or book names are drawn:
// TDB is cleared for display only, not for copies (docs/DATA_RIGHTS.md).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { chromium } from "playwright-core";

const BASE = process.env.BASE ?? "http://127.0.0.1:3002";
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const load = (path) => import("data:text/javascript," + encodeURIComponent(stripTypeScriptTypes(read(path))));

const { NEW_YEAR, plainReference, REFERENCES, ZOMI_GREETING, ZOMI_WISH } = await load("../lib/new-year-verse.ts");
const drawing = stripTypeScriptTypes(read("../lib/new-year-picture.ts")).replace(/^export /gm, "");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const page = await browser.newPage({ bypassCSP: true });
await page.goto(BASE + "/bible/new-year");
mkdirSync(new URL("../public/new-year/", import.meta.url), { recursive: true });
for (const item of REFERENCES) {
  const text = { year: NEW_YEAR, zomiGreeting: ZOMI_GREETING, reference: `Bible verse: ${plainReference(item)}`, wish: ZOMI_WISH, verse: null, credit: "Read it at siamsil.org", invitation: "", link: "" };
  const data = await page.evaluate(async ({ drawing, text }) => {
    const style = getComputedStyle(document.querySelector("#main-content section"));
    const font = (name) => style.getPropertyValue(name) + ", Georgia, serif";
    const canvas = document.createElement("canvas");
    await new Function("canvas", "text", "fonts", `${drawing}
      return loadScene().then((scene) => drawPicture(canvas, 1200, 630, text, scene, fonts));`)(canvas, text, { lettering: font("--font-lettering"), numerals: font("--font-numerals"), verse: font("--font-playfair") });
    return canvas.toDataURL("image/jpeg", 0.85);
  }, { drawing, text });
  writeFileSync(new URL(`../public/new-year/${item.id}.jpg`, import.meta.url), Buffer.from(data.split(",")[1], "base64"));
  console.log(item.id);
}
await browser.close();
