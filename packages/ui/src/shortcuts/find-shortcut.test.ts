import assert from "node:assert/strict";
import { test } from "node:test";
import { isFindShortcut } from "./find-shortcut.ts";

const key = (patch: Partial<KeyboardEvent>) =>
  ({ key: "f", ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...patch }) as KeyboardEvent;

test("Ctrl+F and Cmd+F are the find shortcut", () => {
  assert.equal(isFindShortcut(key({ ctrlKey: true })), true);
  assert.equal(isFindShortcut(key({ metaKey: true })), true);
  assert.equal(isFindShortcut(key({ ctrlKey: true, key: "F" })), true);
});

test("other keys and modifiers are not", () => {
  assert.equal(isFindShortcut(key({})), false);
  assert.equal(isFindShortcut(key({ ctrlKey: true, shiftKey: true })), false);
  assert.equal(isFindShortcut(key({ ctrlKey: true, altKey: true })), false);
  assert.equal(isFindShortcut(key({ ctrlKey: true, key: "g" })), false);
});
