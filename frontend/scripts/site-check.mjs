// Opens every public page of a production build in Chromium and reports only what is wrong.
//
//   npm run build && npm run check:site             all pages
//   npm run check:site -- /library /pricing         only these pages
//   BASE=http://127.0.0.1:3002 npm run check:site   a server that is already running
//
// Problems known today are listed in site-check.known.json. A new problem fails the check, and so does a listed problem that
// is gone: delete its line, so it cannot come back unnoticed. The API is not needed: pages then show their "Can't reach
// Siamsil" notice, which is checked too.
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const PAGES = [
  "/", "/literature", "/zomidictionary", "/zomidictionary?q=water", "/zomitranslate", "/zomitranslate?q=water", "/bible", "/bible/search", "/bible/new-year",
  "/learning", "/learning/citizenship", "/learning/courses", "/library", "/songs", "/zomi-language", "/chat", "/products", "/publisher",
  "/bookstore", "/pricing", "/resources", "/about", "/help", "/privacy", "/terms", "/invite", "/signin", "/signup", "/profile", "/workspace", "/offline",
  "/church-manager/index.html", "/page-that-does-not-exist",
];
// The first view also checks titles, headings and page weight, which do not change with the screen size.
const VIEWS = [
  { name: "phone", width: 390, height: 844, dark: false },
  { name: "phone-dark", width: 390, height: 844, dark: true },
  { name: "small", width: 320, height: 700, dark: false },
  { name: "desktop", width: 1280, height: 800, dark: false },
  { name: "desktop-dark", width: 1280, height: 800, dark: true },
];
const HEADERS = ["content-security-policy", "x-frame-options", "x-content-type-options", "referrer-policy", "permissions-policy"];
const NOT_INDEXED = /^\/(signin|signup|profile|workspace|offline|church-manager|page-that)/;
const MAX_KB = 650;
const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const KNOWN = JSON.parse(readFileSync(new URL("site-check.known.json", import.meta.url), "utf8"));

const only = process.argv.slice(2);
const pages = only.length ? only : PAGES;
const found = new Map(); // "page: problem" -> an example of where
const report = (page, problem, detail = "") => { const key = `${page}: ${problem}`; if (!found.has(key)) found.set(key, detail); };

async function startServer() {
  if (process.env.BASE) return { base: process.env.BASE, stop() {} };
  const port = process.env.PORT ?? "3199";
  const root = fileURLToPath(new URL("..", import.meta.url));
  const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", port], { cwd: root, stdio: "ignore", detached: true, env: { ...process.env, SIAMSIL_SITE_URL: process.env.SIAMSIL_SITE_URL ?? "https://siamsil.org" } });
  const base = `http://127.0.0.1:${port}`;
  const stop = () => { try { process.kill(-child.pid); } catch { /* already gone */ } };
  for (let i = 0; i < 60; i++) {
    if (child.exitCode !== null) break;
    try { await fetch(base); return { base, stop }; } catch { await new Promise((resolve) => setTimeout(resolve, 250)); }
  }
  stop();
  throw new Error("The site did not start. Run `npm run build` first.");
}

function browserOptions() {
  const path = process.env.CHROME_PATH ?? (existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);
  return path ? { executablePath: path } : { channel: "chrome" };
}

async function checkFacts(page, path, response, transferred) {
  const facts = await page.evaluate(() => ({
    title: document.title,
    description: document.querySelector("meta[name=description]")?.getAttribute("content") ?? "",
    canonical: document.querySelector("link[rel=canonical]")?.getAttribute("href") ?? "",
    h1: document.querySelectorAll("h1").length,
    main: document.querySelectorAll("main").length,
  }));
  if (facts.h1 !== 1) report(path, "needs exactly one h1", `has ${facts.h1}`);
  if (facts.main !== 1) report(path, "needs exactly one <main>", `has ${facts.main}`);
  if (/(\b[\w ]+\b) \| (?:.* \| )?\1$/.test(facts.title)) report(path, "title repeats the site name", facts.title);
  if (/, Inc\.?/.test(facts.title)) report(path, "title uses an unconfirmed legal name", facts.title);
  if (!NOT_INDEXED.test(path)) {
    if (facts.description.length < 40) report(path, "description is missing or too short", `${facts.description.length} characters`);
    if (path !== "/literature" && facts.description.startsWith("Siamsil Literature: Zomi dictionary, translation, Bible")) report(path, "description is only the site default");
    if (!facts.canonical) report(path, "no canonical address");
  }
  const missing = HEADERS.filter((name) => !response.headers()[name]);
  if (missing.length) report(path, "security headers missing", missing.join(", "));
  const kb = Math.round((await transferred()) / 1024);
  if (kb > MAX_KB) report(path, `downloads more than ${MAX_KB} KB`, `${kb} KB`);
}

// Synthetic display-API fixtures exercise the multilingual card without reading actual Bible data.
async function mockNewYearBible(page) {
  const versions = [
    { id: "tdb", language_iso: "ctd", abbreviation: "TDB", name: "Synthetic Zomi edition", rights_source: "bible_tdb" },
    { id: "web", language_iso: "eng", abbreviation: "WEB", name: "Synthetic English edition", rights_source: "bible_web" },
    { id: "bjb", language_iso: "mya", abbreviation: "BJB", name: "Synthetic Burmese edition", rights_source: "bible_bjb" },
  ];
  const books = [
    ["PSA", 19, "Psalms", [23, 27, 37, 46, 121]],
    ["PRO", 20, "Proverbs", [3]],
    ["ISA", 23, "Isaiah", [41]],
    ["JOS", 6, "Joshua", [1]],
    ["JHN", 43, "John", [14]],
    ["ROM", 45, "Romans", [15]],
    ["PHP", 50, "Philippians", [4]],
  ].map(([code, book_id, name, chapters]) => ({ code, book_id, name, chapters }));
  const requests = [];
  await page.route(/\/api\/v1\/bible\/versions(?:\/|$|\?)/, async route => {
    const url = new URL(route.request().url());
    const headers = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, OPTIONS", "access-control-allow-headers": "*" };
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (url.pathname === "/api/v1/bible/versions") {
      return route.fulfill({ json: { versions }, headers });
    }
    const match = /^\/api\/v1\/bible\/versions\/([^/]+)\/(books|chapter)$/.exec(url.pathname);
    const version = versions.find(item => item.id === match?.[1]);
    if (!match || !version) return route.fulfill({ status: 404, json: {}, headers });
    if (match[2] === "books") return route.fulfill({ json: { version, books }, headers });
    const chapter = Number(url.searchParams.get("chapter"));
    const book = books.find(item => item.book_id === Number(url.searchParams.get("book_id")));
    if (!book || !book.chapters.includes(chapter)) return route.fulfill({ status: 404, json: {}, headers });
    requests.push({ version: version.id, book: book.code, chapter });
    const verses = Array.from({ length: 30 }, (_, i) => ({
      verse: i + 1, label: String(i + 1),
      text: version.id === "bjb" ? "မြန်မာစာ စမ်းသပ်မှုအတွက် နမူနာစာသားဖြစ်ပါသည်။" : "Synthetic verse text used only to test the responsive card layout.",
    }));
    return route.fulfill({ json: { version, book, chapter, verses }, headers });
  });
  return requests;
}

async function checkPage(browser, base, path, view) {
  const context = await browser.newContext({ viewport: { width: view.width, height: view.height }, serviceWorkers: "block", bypassCSP: true, reducedMotion: "reduce" });
  await context.addInitScript((mode) => { try { localStorage.setItem("siamsil.theme", mode); } catch { /* storage is off */ } }, view.dark ? "dark" : "light");
  const page = await context.newPage();
  const newYearRequests = path === "/bible/new-year" ? await mockNewYearBible(page) : null;
  const finished = [];
  page.on("requestfinished", (request) => finished.push(request));
  page.on("pageerror", (error) => report(path, "script error", String(error).slice(0, 160)));
  page.on("response", (response) => {
    if (response.status() >= 400 && response.url().startsWith(base) && response.request().resourceType() !== "document") report(path, "missing file", response.url().slice(base.length));
  });
  try {
    const response = await page.goto(base + path, { waitUntil: "load", timeout: 20_000 });
    await page.waitForTimeout(400);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (over > 0) report(path, `scrolls sideways (${view.name})`, `${over}px too wide`);
    if (view === VIEWS[0]) {
      await checkFacts(page, path, response, async () => {
        const sizes = await Promise.all(finished.map((request) => request.sizes().catch(() => ({ responseBodySize: 0 }))));
        return sizes.reduce((total, size) => total + size.responseBodySize, 0);
      });
    }
    await page.evaluate(AXE);
    const violations = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] }))
      .violations.map((item) => ({ id: item.id, help: item.help, where: item.nodes[0]?.target.join(" ") ?? "" })));
    for (const item of violations) report(path, `accessibility: ${item.id}`, `${item.help} — ${item.where} (${view.name})`);
    if (newYearRequests) {
      if (await page.locator(".tab-bar, .desktop-sidebar").count()) report(path, "greeting card inherits app navigation");
      await page.getByRole("button", { name: "Receive your verse" }).click();
      await page.locator("blockquote").nth(2).waitFor({ timeout: 10_000 });
      const languages = await page.locator("blockquote").evaluateAll(nodes => nodes.map(node => node.lang));
      if (languages.join(",") !== "ctd,en,my") report(path, "multilingual card has incorrect editions", languages.join(","));
      const selected = new URL(page.url()).searchParams.get("ref");
      if (!selected || newYearRequests.length !== 3 ||
          new Set(newYearRequests.map(item => item.book + ":" + item.chapter)).size !== 1 ||
          new Set(newYearRequests.map(item => item.version)).size !== 3) {
        report(path, "multilingual card did not select one shared reference");
      }
      const revealedOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (revealedOverflow > 0) report(path, `revealed card scrolls sideways (${view.name})`, `${revealedOverflow}px too wide`);
      const revealedViolations = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] })).violations.map(item => ({ id: item.id, help: item.help, where: item.nodes[0]?.target.join(" ") ?? "" })));
      for (const item of revealedViolations) report(path, `revealed card accessibility: ${item.id}`, `${item.help} — ${item.where} (${view.name})`);
    }
  } catch (error) {
    report(path, "did not load", String(error).split("\n")[0]);
  } finally {
    await context.close();
  }
}

const started = Date.now();
const server = await startServer();
let browser;
try {
  browser = await chromium.launch(browserOptions());
  const jobs = pages.flatMap((path) => VIEWS.map((view) => [path, view]));
  const worker = async () => { for (let job = jobs.shift(); job; job = jobs.shift()) await checkPage(browser, server.base, ...job); };
  await Promise.all(Array.from({ length: 4 }, worker));
} finally {
  await browser?.close();
  server.stop();
}

const known = new Set(KNOWN.filter((key) => pages.some((path) => key.startsWith(`${path}: `))));
const fresh = [...found].filter(([key]) => !known.has(key)).sort();
const gone = [...known].filter((key) => !found.has(key)).sort();
for (const [key, detail] of fresh) console.log(`NEW    ${key}${detail ? ` — ${detail}` : ""}`);
for (const key of gone) console.log(`FIXED  ${key} — delete this line from scripts/site-check.known.json`);
console.log(`${pages.length} pages x ${VIEWS.length} views in ${Math.round((Date.now() - started) / 1000)}s: ${fresh.length} new, ${gone.length} fixed but still listed, ${known.size - gone.length} known.`);
process.exitCode = fresh.length || gone.length ? 1 : 0;
