import { expect, test } from "vitest";
import { niceMax } from "~/ui/nice-max";

test("niceMax rounds up to an axis that splits into four round steps", () => {
  expect(niceMax(3)).toBe(4);
  expect(niceMax(160)).toBe(160);
  expect(niceMax(283)).toBe(320);
  expect(niceMax(430)).toBe(600);
});
