import assert from "node:assert/strict";
import { test } from "node:test";

import { INVITE_EMAIL, INVITE_SMS, INVITE_TEXT, INVITE_URL } from "./invite.ts";

test("text and email invitations carry the message and link, and name no recipient", () => {
  const body = `${INVITE_TEXT} ${INVITE_URL}`;
  assert.equal(decodeURIComponent(INVITE_SMS.replace("sms:?&body=", "")), body);
  const mail = new URL(INVITE_EMAIL);
  assert.equal(mail.pathname, "");
  assert.equal(mail.searchParams.get("body"), body);
});
