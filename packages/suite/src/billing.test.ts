import assert from "node:assert/strict";
import { test } from "node:test";
import { readBillingMessage, signBillingMessage } from "./billing.ts";

const secret = "a-test-secret-that-is-long-enough-0123456789";
const now = new Date("2026-12-23T10:00:00Z");
const data = { workspaceId: "w1", amountCents: 1200 };
const message = signBillingMessage(secret, "charge", "deploy", data, now);

test("a signed message gives its data back for 60 seconds", () => {
  assert.deepEqual(readBillingMessage(secret, "charge", "deploy", message, now), { data });
  const late = new Date(now.getTime() + 60_000);
  assert.equal(readBillingMessage(secret, "charge", "deploy", message, late), null);
});

test("a message works only for its purpose, its app and its secret", () => {
  assert.equal(readBillingMessage(secret, "summary", "deploy", message, now), null);
  assert.equal(readBillingMessage(secret, "charge", "files", message, now), null);
  assert.equal(readBillingMessage(`${secret}x`, "charge", "deploy", message, now), null);
});

test("a changed amount, a missing part and plain text are refused", () => {
  const [version, , signature] = message.split(".");
  const forged = Buffer.from(
    JSON.stringify({ expires: 9e9, data: { ...data, amountCents: 1 } }),
  ).toString("base64url");
  for (const bad of [`${version}.${forged}.${signature}`, `${version}.${forged}`, `${message}.x`, "", "{}"]) {
    assert.equal(readBillingMessage(secret, "charge", "deploy", bad, now), null);
  }
});
