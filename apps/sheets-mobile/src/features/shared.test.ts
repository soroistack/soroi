/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The phone uses copies of the web app's formula engine, formats and formula picking, so values and
// references match on every device. This test fails when a copy drifts from apps/sheets.

const web = (path: string) =>
  readFileSync(
    new URL(`../../../sheets/src/features/${path}`, import.meta.url),
    "utf8",
  );
const phone = (path: string) =>
  readFileSync(new URL(`./${path}`, import.meta.url), "utf8");

describe("copies of the web app's code", () => {
  it.each([
    "formulas/address.ts",
    "formulas/cases.json",
    "formulas/evaluate.ts",
    "formulas/formulas.test.ts",
    "formulas/functions.ts",
    "formulas/parse.ts",
    "formulas/refs.ts",
    "formulas/tokens.ts",
    "formulas/values.ts",
    "workbooks/format.ts",
    "grid/geometry.ts",
    "grid/selection.ts",
    "grid/selection.test.ts",
  ])("%s is the same", (path) => {
    expect(phone(path)).toBe(web(path));
  });
});
