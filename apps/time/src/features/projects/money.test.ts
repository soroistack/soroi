import { describe, expect, it } from "vitest";
import {
  amountCents,
  formatEuros,
  parseEuros,
} from "~/features/projects/money";

const hour = 3600_000;

describe("money", () => {
  it("prices the hours as the export rounds them", () => {
    expect(amountCents(2.5 * hour, 8550)).toBe(21375);
    // 20 minutes shows as 0.33 h, so the amount is 0.33 x 60.00.
    expect(amountCents(hour / 3, 6000)).toBe(1980);
  });

  it("reads a price from a form field", () => {
    expect(parseEuros("85")).toBe(8500);
    expect(parseEuros("€ 85,5")).toBe(8550);
    expect(parseEuros("")).toBeNull();
    expect(parseEuros("85.555")).toBeUndefined();
    expect(parseEuros("-5")).toBeUndefined();
  });

  it("formats euros", () => {
    expect(formatEuros(123450)).toBe("€1,234.50");
  });
});
