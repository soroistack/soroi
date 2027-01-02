/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Messages and emojis read the same on the web and the phone, so these files are copies.
// This test fails when a copy drifts from apps/chat.

const web = (path: string) =>
  readFileSync(
    new URL(`../../../chat/src/features/${path}`, import.meta.url),
    "utf8",
  );
const phone = (path: string) =>
  readFileSync(new URL(`./${path}`, import.meta.url), "utf8");

describe("copies of the web app's code", () => {
  it.each([
    "messages/message-text.ts",
    "messages/mentions.ts",
    "emojis/emoji-search.ts",
    "emojis/unicode-emojis.json",
  ])("%s is the same", (path) => {
    expect(phone(path)).toBe(web(path));
  });
});
