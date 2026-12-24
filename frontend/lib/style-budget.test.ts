import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

// The old shared stylesheets may only shrink (docs/ENGINEERING_GUIDE.md, "Styles"). New styles go in a CSS Module next to the
// component. When you make one of these numbers smaller, lower its limit here in the same change; never raise one.
const LIMITS = { files: 22, lines: 5249, important: 175, colors: 197 };

const root = join(import.meta.dirname, "..");
const files = readdirSync(join(root, "app"), { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".css") && !file.endsWith(".module.css"));
const text = files.map((file) => readFileSync(join(root, "app", file), "utf8")).join("\n");

test("the shared stylesheets only get smaller", () => {
  const now = {
    files: files.length,
    lines: text.split("\n").length,
    important: text.match(/!important/g)?.length ?? 0,
    colors: new Set(text.toLowerCase().match(/#[0-9a-f]{3,8}\b/g)).size,
  };
  for (const [name, limit] of Object.entries(LIMITS)) assert.ok(now[name as keyof typeof now] <= limit, `${name}: ${now[name as keyof typeof now]} is over the limit of ${limit}`);
});

test("no shared rule styles something that no longer exists", () => {
  const report = execFileSync(process.execPath, ["scripts/unused-styles.mjs"], { cwd: root, encoding: "utf8" });
  assert.equal(report.trim(), "0 unused lines.", report);
});
