import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { PRODUCT_LINKS, TAB_BAR, TOOL_GROUPS, activeTab, hidesTabBar, isToolPath, isWebsiteRoute, type ToolLink } from "./literature.ts";

const read = (path: string) => readFileSync(join(import.meta.dirname, "..", path), "utf8");

test("the tools are listed once, in groups, and the flat list is exactly those groups in order", () => {
  assert.deepEqual(PRODUCT_LINKS, TOOL_GROUPS.flatMap((group): readonly ToolLink[] => group.items));
  assert.equal(new Set(PRODUCT_LINKS.map(({ href }) => href)).size, PRODUCT_LINKS.length, "a tool appears twice");
  assert.deepEqual(TOOL_GROUPS.map(({ title }) => title), ["Language tools", "Scripture & worship", "Library & learning"]);
});

test("tool pages are recognised for the 'current section' mark, and public pages are not", () => {
  for (const path of ["/zomidictionary", "/zomitranslate", "/chat", "/bible", "/bible/search", "/songs", "/library", "/learning", "/learning/citizenship"]) assert.ok(isToolPath(path), path);
  for (const path of ["/", "/about", "/pricing", "/products", "/bibles", "/church-manager/index.html"]) assert.ok(!isToolPath(path), path);
  assert.ok(PRODUCT_LINKS.every(({ href }) => !isWebsiteRoute(href)), "a tool must not be a public website route");
});

test("the header, the phone menu and the tool rail are all built from TOOL_GROUPS, and there is one header component", () => {
  const header = read("components/PublicHeader.tsx");
  const shell = read("components/SidebarNav.tsx");
  assert.match(header, /TOOL_GROUPS\.map/, "the Products menu or phone menu is not built from TOOL_GROUPS");
  assert.ok((header.match(/TOOL_GROUPS\.map/g) ?? []).length >= 2, "both the Products menu and the phone menu must use TOOL_GROUPS");
  assert.match(shell, /TOOL_GROUPS\.map/, "the tool rail is not built from TOOL_GROUPS");
  assert.ok((shell.match(/<PublicHeader /g) ?? []).length === 2, "public pages and tool pages must both render PublicHeader");
  assert.doesNotMatch(shell, /shell-topbar/, "the old tool-page top bar is back");
});

test("the phone tab bar has five tabs, each a real page, and lights up the right one", () => {
  assert.deepEqual(TAB_BAR.map(({ label }) => label), ["Dictionary", "Translate", "Bible", "Songs", "Library"]);
  assert.equal(activeTab("/zomidictionary"), "/zomidictionary");
  assert.equal(activeTab("/bible/search"), "/bible");
  assert.equal(activeTab("/songs"), "/songs");
  assert.equal(activeTab("/learning/citizenship"), "/library", "Learn sits under Library");
  for (const path of ["/", "/about", "/pricing", "/chat", "/nope", "/bibles", "/workspace"]) assert.equal(activeTab(path), null, path);
  assert.ok(hidesTabBar("/chat") && !hidesTabBar("/bible") && !hidesTabBar("/"));
});

test("the tab bar is on every public page, including the 404 page, through the shared shell", () => {
  const shell = read("components/SidebarNav.tsx");
  assert.equal(shell.match(/<BottomNav \/>/g)?.length, 2, "both the website and tool layouts render it");
  assert.ok(!read("app/not-found.tsx").includes("BottomNav"), "the 404 page gets it from the shell, not twice");
});

test("My Workspace is in the phone menu, since it has no tab", () => {
  assert.match(read("components/PublicHeader.tsx"), /<Link href="\/workspace"[^>]*>My Workspace<\/Link>\}\s*<\/div>\s*<\/nav>/);
});

test("the Bible bar sticks to the very top, so verses never show above it", () => {
  const css = read("app/(public)/bible/bible.css");
  const tops = [...css.matchAll(/\.sb-toolbar \{([^}]*)\}/g)].flatMap(([, body]) => [...body.matchAll(/(?:^|[\s;])top:\s*([^;]+);/g)].map(([, top]) => top));
  assert.deepEqual(tops, ["0"]);
});
