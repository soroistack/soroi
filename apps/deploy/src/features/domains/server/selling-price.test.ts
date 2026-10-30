import { describe, expect, it } from "vitest";
import {
  eurCents,
  sellingCents,
} from "~/features/domains/server/selling-price";

const pricing = { usdEurRate: 0.93, markupPct: 15, fixedCents: 200 };

describe("domain selling price", () => {
  it("converts USD to EUR, adds the percentage and the fixed markup", () => {
    // 1108 × 0.93 = 1030.44 → × 1.15 = 1185.006 → 1186 (up) + 200.
    expect(sellingCents({ cents: 1108, currency: "USD" }, pricing)).toBe(1386);
  });

  it("does not convert EUR costs", () => {
    // 1190 × 1.15 = 1368.5 → 1369 + 200.
    expect(sellingCents({ cents: 1190, currency: "EUR" }, pricing)).toBe(1569);
  });

  it("rounds up to whole cents, never down", () => {
    expect(
      sellingCents(
        { cents: 1, currency: "USD" },
        { usdEurRate: 0.93, markupPct: 0, fixedCents: 0 },
      ),
    ).toBe(1);
    // Exactly whole: no extra cent from floating point.
    expect(
      sellingCents(
        { cents: 1000, currency: "EUR" },
        { usdEurRate: 1, markupPct: 15, fixedCents: 0 },
      ),
    ).toBe(1150);
  });

  it("uses the given rate, e.g. an operator override", () => {
    expect(
      sellingCents(
        { cents: 1000, currency: "USD" },
        { usdEurRate: 0.5, markupPct: 0, fixedCents: 0 },
      ),
    ).toBe(500);
    expect(eurCents({ cents: 10_000, currency: "USD" }, 0.93)).toBe(9300);
  });
});
