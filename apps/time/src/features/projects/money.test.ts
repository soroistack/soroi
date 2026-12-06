import { describe, expect, it } from "vitest";
import {
  amountCents,
  formatMoney,
  parseAmount,
} from "~/features/projects/money";

const hour = 3600_000;

describe("money", () => {
  it("prices the hours as the export rounds them", () => {
    expect(amountCents(2.5 * hour, 8550)).toBe(21375);
    // 20 minutes shows as 0.33 h, so the amount is 0.33 x 60.00.
    expect(amountCents(hour / 3, 6000)).toBe(1980);
  });

  it("reads a price from a form field", () => {
    expect(parseAmount("85")).toBe(8500);
    expect(parseAmount("85,5")).toBe(8550);
    expect(parseAmount("")).toBeNull();
    expect(parseAmount("85.555")).toBeUndefined();
    expect(parseAmount("-5")).toBeUndefined();
  });

  it("formats money in the client's currency", () => {
    expect(formatMoney(123450, "EUR")).toBe("€1,234.50");
    expect(formatMoney(8500, "GBP")).toBe("£85.00");
  });
});
