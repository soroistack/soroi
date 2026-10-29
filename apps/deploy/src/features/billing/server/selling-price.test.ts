import { describe, expect, it } from "vitest";
import {
  HOURS_PER_MONTH,
  markupToBasisPoints,
  sellingCents,
  sellingMillicents,
} from "~/features/billing/server/selling-price";

describe("selling price", () => {
  it("adds the markup to the exact decimal and rounds up to the cent", () => {
    // 4.49 * 1.2 = 5.388 -> 5.39
    expect(sellingCents("4.4900000000", 2000)).toBe(539);
    // 5.00 * 1.2 = 6.00 exactly, so no rounding up.
    expect(sellingCents("5.0000000000", 2000)).toBe(600);
    // 0.0001 * 1.2 = 0.00012 -> 1 cent.
    expect(sellingCents("0.0001000000", 2000)).toBe(1);
    expect(sellingCents("0", 2000)).toBe(0);
    // No float error: 0.1 + markup 0 stays 10 cents.
    expect(sellingCents("0.1", 0)).toBe(10);
  });

  it("multiplies per-unit prices before rounding", () => {
    // 0.0572 * 40 GB = 2.288, * 1.2 = 2.7456 -> 2.75
    expect(sellingCents("0.0572000000", 2000, { quantity: 40 })).toBe(275);
    // Rounding each GB first would give 7 * 40 = 280 cents.
    expect(sellingCents("0.0572000000", 2000)).toBe(7);
  });

  it("applies a percentage, e.g. backups at 20% of the server price", () => {
    // 4.49 * 0.2 = 0.898, * 1.2 = 1.0776 -> 1.08
    expect(sellingCents("4.4900000000", 2000, { percent: "20" })).toBe(108);
  });

  it("keeps sub-cent precision for hourly prices", () => {
    // 0.0080 * 1.2 = 0.0096 euro = 0.96 cents = 960 millicents.
    expect(sellingMillicents("0.0080000000", 2000)).toBe(960);
    // 0.0008 * 1.17 = 0.000936 euro = 93.6 millicents -> 94.
    expect(sellingMillicents("0.0008000000", 1700)).toBe(94);
    // 0.50 a month over 730 hours, * 1.2 = 0.000821917… euro -> 83 millicents.
    expect(
      sellingMillicents("0.5000000000", 2000, { divisor: HOURS_PER_MONTH }),
    ).toBe(83);
  });

  it("converts markup percentages to basis points", () => {
    expect(markupToBasisPoints(20)).toBe(2000);
    expect(markupToBasisPoints(17.5)).toBe(1750);
    expect(() => markupToBasisPoints(-1)).toThrow();
  });

  it("rejects malformed amounts and factors", () => {
    expect(() => sellingCents("4,49", 2000)).toThrow();
    expect(() => sellingCents("-1", 2000)).toThrow();
    expect(() => sellingCents("1", 2000, { quantity: 1.5 })).toThrow();
  });
});
