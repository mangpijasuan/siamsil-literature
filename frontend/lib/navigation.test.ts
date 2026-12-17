import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { PRODUCT_LINKS, TOOL_GROUPS, isToolPath, isWebsiteRoute, type ToolLink } from "./literature.ts";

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
