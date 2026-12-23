import assert from "node:assert/strict";
import { test } from "node:test";
import { defaultAccess, splitToolName } from "./apps";
import { signRelayToken, verifyRelayToken } from "./relay-token";
import type { RelayClaims } from "./relay-token";

const secret = "a-test-secret-that-is-long-enough-0123456789";
const claims: RelayClaims = {
  app: "deploy",
  userId: "u1",
  workspaceId: "w1",
  access: "read",
  connectionId: "c1",
  clientName: "Claude Code",
};
const now = new Date("2026-12-02T10:00:00Z");

test("a signed token verifies for its app", () => {
  const token = signRelayToken(secret, claims, now);
  assert.deepEqual(verifyRelayToken(secret, token, "deploy", now), claims);
});

test("a token for another app is refused", () => {
  const token = signRelayToken(secret, claims, now);
  assert.equal(verifyRelayToken(secret, token, "design", now), null);
});

test("an expired token is refused", () => {
  const token = signRelayToken(secret, claims, now);
  assert.equal(verifyRelayToken(secret, token, "deploy", new Date(now.getTime() + 61_000)), null);
});

test("another secret or a changed body is refused", () => {
  const token = signRelayToken(secret, claims, now);
  assert.equal(verifyRelayToken(`${secret}x`, token, "deploy", now), null);
  const [version, , signature] = token.split(".");
  const forged = Buffer.from(JSON.stringify({ ...claims, access: "write", exp: 9e9 })).toString("base64url");
  assert.equal(verifyRelayToken(secret, `${version}.${forged}.${signature}`, "deploy", now), null);
});

test("an agent reaches the computer only after the person says so", () => {
  assert.equal(defaultAccess("computer"), "off");
  assert.equal(defaultAccess("notes"), "write");
});

test("tool names split at the app prefix", () => {
  assert.deepEqual(splitToolName("deploy_list_apps"), { app: "deploy", tool: "list_apps" });
  assert.deepEqual(splitToolName("computer_pdf_read"), { app: "computer", tool: "pdf_read" });
  assert.equal(splitToolName("account_list"), null);
  assert.equal(splitToolName("deploy_"), null);
});
