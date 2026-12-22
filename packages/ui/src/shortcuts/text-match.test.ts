import assert from "node:assert/strict";
import { test } from "node:test";
import { matchesText } from "./text-match.ts";

test("every word must be in one of the fields", () => {
  assert.equal(matchesText("web prod", "web-app", "prod-1"), true);
  assert.equal(matchesText("WEB", "web-app"), true);
  assert.equal(matchesText("web staging", "web-app", "prod-1"), false);
});

test("an empty query matches, empty fields are skipped", () => {
  assert.equal(matchesText("  ", null), true);
  assert.equal(matchesText("x", null, undefined), false);
});
