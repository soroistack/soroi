/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { hueColors } from "~/features/calendars/colors";

// The phone uses copies of the web app's pure code, so both put events on the same days and read notes the same way.
// This test fails when a copy drifts from apps/calendar.

const web = (path: string) =>
  readFileSync(
    new URL(`../../../calendar/src/features/${path}`, import.meta.url),
    "utf8",
  );
const phone = (path: string) =>
  readFileSync(new URL(`./${path}`, import.meta.url), "utf8");

describe("copies of the web app's code", () => {
  it.each([
    "views/days.ts",
    "views/format.ts",
    "events/kind.ts",
    "events/repeat.ts",
    "events/repeat.test.ts",
    "events/repeat-presets.ts",
    "events/event-form.ts",
    "events/series-label.ts",
    "events/notes-markdown.ts",
    "events/notes-markdown.test.ts",
    "events/join-link.ts",
  ])("%s is the same", (path) => {
    expect(phone(path)).toBe(web(path));
  });
});

describe("hueColors", () => {
  it("gives a light fill with dark ink in light mode, and the other way round", () => {
    const light = hueColors(230, false);
    const dark = hueColors(230, true);
    const lum = (hex: string) =>
      [1, 3, 5].reduce((sum, i) => sum + parseInt(hex.slice(i, i + 2), 16), 0);
    expect(lum(light.fill)).toBeGreaterThan(lum(light.ink));
    expect(lum(dark.fill)).toBeLessThan(lum(dark.ink));
    expect(light.fill).toMatch(/^#[0-9a-f]{6}$/);
  });
});
