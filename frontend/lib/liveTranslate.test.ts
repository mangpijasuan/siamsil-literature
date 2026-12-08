import assert from "node:assert/strict";
import { test } from "node:test";
import { currentLiveDraft } from "./liveTranslate.ts";

test("live results are hidden when input, language or composition state changes", () => {
  const draft = { text: "example", direction: "ctd-en" } as const;
  assert.equal(currentLiveDraft(draft, "example", "ctd-en", true, false), draft);
  assert.equal(currentLiveDraft(draft, "example changed", "ctd-en", true, false), null);
  assert.equal(currentLiveDraft(draft, "example", "en-ctd", true, false), null);
  assert.equal(currentLiveDraft(draft, "example", "ctd-en", false, false), null);
  assert.equal(currentLiveDraft(draft, "example", "ctd-en", true, true), null);
  assert.equal(currentLiveDraft(draft, " ", "ctd-en", true, false), null);
});
