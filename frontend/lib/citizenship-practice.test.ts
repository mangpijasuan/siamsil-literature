import { test } from "node:test";
import { strict as assert } from "node:assert";
import { isCorrectChoice } from "./citizenship-practice.ts";

test("practice accepts only a complete pair when a question asks for two rights", () => {
  const answers = ["Life", "Liberty", "Pursuit of happiness"];
  const pairs = ["Life and liberty"];
  assert.equal(isCorrectChoice("Life and liberty", answers, pairs), true);
  assert.equal(isCorrectChoice("Life", answers, pairs), false);
  assert.equal(isCorrectChoice("Life and education", answers, pairs), false);
});

test("other questions accept their regular answers case-insensitively", () => {
  assert.equal(isCorrectChoice("27", ["Twenty-seven", "27"]), true);
  assert.equal(isCorrectChoice("SPEECH", ["Speech"]), true);
  assert.equal(isCorrectChoice("10", ["27"]), false);
});
