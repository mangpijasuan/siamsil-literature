import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { problemForStatus, problemText } from "./problems.ts";

const read = (path: string) => readFileSync(join(import.meta.dirname, "..", path), "utf8");

test("each kind of failure gets its own plain title, and only failures that can change offer Try again", () => {
  assert.deepEqual(problemForStatus(0, "Dictionary"), { kind: "offline", title: "Can't reach Siamsil", message: "Check your internet connection, then try again.", retry: true });
  assert.equal(problemForStatus(408, "Bible").kind, "slow");
  assert.equal(problemForStatus(504, "Bible").kind, "slow");
  assert.equal(problemForStatus(429, "Translation").kind, "busy");
  assert.equal(problemForStatus(500, "Bible").kind, "error");
  assert.equal(problemForStatus(502, "Bible").retry, true);
  const missing = problemForStatus(503, "Dictionary");
  assert.deepEqual([missing.kind, missing.title, missing.retry], ["unavailable", "Dictionary isn't available yet", false]);
});

test("the developer hint for a missing language database appears only in development", () => {
  assert.ok(!problemForStatus(503, "Dictionary").message.includes("build_language_db"));
  assert.ok(problemForStatus(503, "Dictionary", true).message.includes("build_language_db"));
});

test("errors never blame the visitor, and the one-line form keeps title and message", () => {
  assert.match(problemForStatus(500, "Bible").message, /on our side, not yours/);
  assert.equal(problemText(problemForStatus(0, "Bible")), "Can't reach Siamsil. Check your internet connection, then try again.");
});

test("pages show failures through the shared notice, not one-off grey boxes", () => {
  for (const file of ["components/DictionaryShell.tsx", "components/TranslateClient.tsx", "components/SongsClient.tsx", "components/LearningClient.tsx", "components/CourseCatalog.tsx", "app/(public)/bible/page.tsx", "app/(public)/bible/search/page.tsx", "app/(public)/chat/page.tsx", "app/(public)/error.tsx", "app/not-found.tsx"]) {
    assert.match(read(file), /StatusNotice/, `${file} should use StatusNotice`);
  }
  assert.ok(!read("components/LearningClient.tsx").includes("#e8e8e8"), "the hard-coded grey error box is gone");
});
