import type { SpendCapInput } from "~/features/billing/server/spend-cap";
import { describe, expect, it } from "vitest";
import { decideSpendCap } from "~/features/billing/server/spend-cap";

const base: SpendCapInput = {
  paid: true,
  planMonthlyCents: 707,
  cardStatus: "active",
  paymentState: "ok",
  unpaidStage: "none",
  projectedMonthCents: 1000,
  spendCapCents: 5000,
};

describe("spend cap", () => {
  it.each([
    ["free plan without a card", { paid: false, cardStatus: "none" }, true],
    [
      "free plan while past due",
      { paid: false, paymentState: "past_due" },
      true,
    ],
    ["paid plan with a card under the cap", {}, true],
    ["paid plan exactly at the cap", { projectedMonthCents: 4293 }, true],
    ["paid plan one cent over the cap", { projectedMonthCents: 4294 }, false],
    ["paid plan without a card", { cardStatus: "none" }, false],
    ["paid plan with a declined card", { cardStatus: "failed" }, false],
    [
      "paid plan in the first 7 days past due",
      { paymentState: "past_due", unpaidStage: "past_due" },
      true,
    ],
    [
      "paid plan past due 7 days or more",
      { paymentState: "past_due", unpaidStage: "blocked" },
      false,
    ],
    ["paid plan while suspended", { paymentState: "suspended" }, false],
  ] as const)("%s", (_name, overrides, ok) => {
    expect(decideSpendCap({ ...base, ...overrides }).ok).toBe(ok);
  });

  it("asks for a card first", () => {
    expect(decideSpendCap({ ...base, cardStatus: "none" })).toEqual({
      ok: false,
      reason: "Add a card first. Paid resources need a card in Billing.",
    });
  });

  it("states the numbers when the cap blocks", () => {
    const result = decideSpendCap({ ...base, projectedMonthCents: 4500 });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toContain("€52.07");
      expect(result.reason).toContain("€45.00 projected");
      expect(result.reason).toContain("€7.07");
      expect(result.reason).toContain("€50.00 spend cap");
    }
  });
});
