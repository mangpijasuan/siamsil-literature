// Shows whether a style change altered any page, without anyone having to look at pictures.
//
//   npm run build && npm run look:save       before the change: photograph every page
//   (change the styles)
//   npm run build && npm run look:compare    after: list the pages that differ and by how much
//
// Pages are photographed light and dark at three widths. Pictures stay in .look/ (not in Git); for each page that differs,
// .look/changed/ holds the new picture. Run both steps with the API in the same state (both on, or both off).
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const PAGES = ["/", "/literature", "/zomidictionary", "/zomidictionary?q=water", "/zomitranslate", "/zomitranslate?q=water", "/bible", "/bible/search", "/bible/new-year",
  "/learning", "/learning/citizenship", "/learning/courses", "/library", "/songs", "/zomi-language", "/chat", "/products", "/publisher", "/bookstore",
  "/pricing", "/resources", "/about", "/help", "/privacy", "/terms", "/invite", "/signin", "/workspace", "/offline", "/church-manager/index.html", "/page-that-does-not-exist"];
const WIDTHS = [["phone", 390], ["tablet", 820], ["desktop", 1280]];
const mode = process.argv[2];
if (mode !== "save" && mode !== "compare") { console.error("Use: compare-pages.mjs save | compare"); process.exit(2); }

const root = fileURLToPath(new URL("..", import.meta.url));
const saved = `${root}.look/saved`, changed = `${root}.look/changed`;
if (mode === "compare" && !existsSync(saved)) { console.error("Nothing to compare with. Run `npm run look:save` on the old build first."); process.exit(2); }
rmSync(mode === "save" ? saved : changed, { recursive: true, force: true });
mkdirSync(mode === "save" ? saved : changed, { recursive: true });

const port = process.env.PORT ?? "3198";
const base = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", port], { cwd: root, stdio: "ignore", detached: true, env: { ...process.env, SIAMSIL_SITE_URL: process.env.SIAMSIL_SITE_URL ?? "https://siamsil.org" } });
let browser;
try {
  for (let i = 0; ; i++) {
    try { await fetch(base); break; } catch (error) { if (i > 60 || server.exitCode !== null) throw error; await new Promise((resolve) => setTimeout(resolve, 250)); }
  }
  // Learning, Courses and the Literature home keep a saved copy for a minute. Ask for every page once, so both runs show a fresh one.
  await Promise.all(PAGES.map((page) => fetch(base + page).then((response) => response.text())));
  await new Promise((resolve) => setTimeout(resolve, 2000));
  const path = process.env.CHROME_PATH ?? (existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);
  browser = await chromium.launch(path ? { executablePath: path } : { channel: "chrome" });
  const differ = await browser.newPage(); // compares two pictures on a canvas
  const jobs = PAGES.flatMap((page) => WIDTHS.flatMap(([name, width]) => ["light", "dark"].map((theme) => ({ page, name, width, theme }))));
  const count = jobs.length, results = [];
  const worker = async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const context = await browser.newContext({ viewport: { width: job.width, height: 900 }, serviceWorkers: "block", reducedMotion: "reduce" });
      await context.addInitScript((theme) => { try { localStorage.setItem("siamsil.theme", theme); } catch { /* storage is off */ } }, job.theme);
      const page = await context.newPage();
      await page.clock.setFixedTime(new Date("2026-01-15T12:00:00Z"));
      await page.goto(base + job.page, { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await page.waitForTimeout(350);
      const picture = await page.screenshot({ fullPage: true, animations: "disabled" });
      await context.close();
      const file = `${job.page.replace(/\W+/g, "_")}_${job.name}_${job.theme}.png`;
      if (mode === "save") { writeFileSync(`${saved}/${file}`, picture); continue; }
      if (!existsSync(`${saved}/${file}`)) { writeFileSync(`${changed}/${file}`, picture); results.push(`NEW     ${job.page} (${job.name}, ${job.theme})`); continue; }
      const before = readFileSync(`${saved}/${file}`);
      if (before.equals(picture)) continue;
      const share = await differ.evaluate(async ([a, b]) => {
        const load = async (data) => { const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob()); const canvas = new OffscreenCanvas(image.width, image.height); const draw = canvas.getContext("2d"); draw.drawImage(image, 0, 0); return draw.getImageData(0, 0, image.width, image.height); };
        const [x, y] = [await load(a), await load(b)];
        if (x.width !== y.width || x.height !== y.height) return `size ${x.width}x${x.height} -> ${y.width}x${y.height}`;
        let off = 0;
        for (let i = 0; i < x.data.length; i += 4) if (Math.abs(x.data[i] - y.data[i]) > 8 || Math.abs(x.data[i + 1] - y.data[i + 1]) > 8 || Math.abs(x.data[i + 2] - y.data[i + 2]) > 8) off++;
        return off > 20 ? `${off} pixels` : ""; // a few stray pixels are drawing noise
      }, [before.toString("base64"), picture.toString("base64")]);
      if (!share) continue;
      writeFileSync(`${changed}/${file}`, picture);
      results.push(`CHANGED ${job.page} (${job.name}, ${job.theme}): ${share}`);
    }
  };
  await Promise.all(Array.from({ length: 5 }, worker));
  if (mode === "save") console.log(`Saved ${count} pictures.`);
  else { for (const line of results.sort()) console.log(line); console.log(`${count} pictures compared, ${results.length} changed.`); }
} finally {
  await browser?.close();
  try { process.kill(-server.pid); } catch { /* already gone */ }
}
