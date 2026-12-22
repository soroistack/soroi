/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The phone uses copies of the web app's pure money code, so both round and check the same way.
// This test fails when a copy drifts from apps/split.

const web = (path: string) =>
  readFileSync(
    new URL(`../../../split/src/features/${path}`, import.meta.url),
    "utf8",
  );
const phone = (path: string) =>
  readFileSync(new URL(`./${path}`, import.meta.url), "utf8");

describe("copies of the web app's code", () => {
  it.each([
    "money/amount.ts",
    "money/split.ts",
    "money/settle.ts",
    "money/money.test.ts",
    "entries/days.ts",
    "entries/photo-limits.ts",
    "entries/receipt-text.ts",
    "entries/receipt-text.test.ts",
    "payments/pay-details.ts",
    "payments/pay-details.test.ts",
    "payments/qr.ts",
  ])("%s is the same", (path) => {
    expect(phone(path)).toBe(web(path));
  });

  it("entries-csv.ts differs only in its type import", () => {
    const strip = (text: string) =>
      text
        .split("\n")
        .filter((line) => !line.startsWith("import type { GroupData }"))
        .join("\n");
    expect(strip(phone("entries/entries-csv.ts"))).toBe(
      strip(web("entries/entries-csv.ts")),
    );
  });

  it("use-expense-form.ts differs only in its type import and note", () => {
    const strip = (text: string) =>
      text
        .split("\n")
        .filter(
          (line) =>
            !line.startsWith("import type { EntryData, GroupData }") &&
            !line.startsWith("// A copy of apps/split"),
        )
        .join("\n");
    expect(strip(phone("expense/use-expense-form.ts"))).toBe(
      strip(web("entries/components/use-expense-form.ts")),
    );
  });

  it("use-receipt.ts differs only in its type import", () => {
    const strip = (text: string) =>
      text
        .split("\n")
        .filter((line) => !line.startsWith("import type { ExpenseForm }"))
        .join("\n");
    expect(strip(phone("expense/use-receipt.ts"))).toBe(
      strip(web("entries/components/use-receipt.ts")),
    );
  });
});
