import { expect, test } from "vitest";
import {
  formatChange,
  formatCount,
  formatDay,
  formatRate,
} from "~/ui/format-number";

test("formatCount keeps small numbers whole and shortens big ones", () => {
  expect(formatCount(9_876)).toBe("9,876");
  expect(formatCount(12_345)).toBe("12.3K");
});

test("formatChange signs the change", () => {
  expect(formatChange(0.25)).toBe("+25%");
  expect(formatChange(-0.4)).toBe("−40%");
  expect(formatChange(0.001)).toBe("0%");
});

test("formatRate and formatDay", () => {
  expect(formatRate(0.034)).toBe("3.4%");
  expect(formatDay("2026-11-25")).toBe("Nov 25");
});
