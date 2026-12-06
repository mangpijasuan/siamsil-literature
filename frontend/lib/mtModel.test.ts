import assert from "node:assert/strict";
import { test } from "node:test";

import { pickDefaultSystem } from "./mtModel.ts";

test("the model defaults to Everyday, a remembered pick wins, and a stale pick is ignored", () => {
  const names = ["nllb-zomi-bible-v1", "nllb-zomi-everyday-v1"];
  assert.equal(pickDefaultSystem(names, null, "nllb-zomi-bible-v1"), "nllb-zomi-everyday-v1");
  assert.equal(pickDefaultSystem(names, "nllb-zomi-bible-v1", null), "nllb-zomi-bible-v1");
  assert.equal(pickDefaultSystem(names, "removed-model", null), "nllb-zomi-everyday-v1");
  assert.equal(pickDefaultSystem(["only-model"], null, "only-model"), "only-model");
  assert.equal(pickDefaultSystem(["a", "b"], null, "b"), "b");
  assert.equal(pickDefaultSystem([], null, "OpenAI"), "OpenAI");
  assert.equal(pickDefaultSystem([], null, null), null);
});
