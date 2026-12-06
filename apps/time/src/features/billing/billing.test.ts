import { describe, expect, it } from "vitest";
import {
  billedMs,
  parseMultiplier,
  ruledMs,
  ruleText,
} from "~/features/billing/billing";

const min = 60_000;

describe("billing rule", () => {
  it("raises short entries to the minimum, then rounds up", () => {
    const rule = { minMinutes: 30, roundMinutes: 15 };
    expect(ruledMs(10 * min, rule)).toBe(30 * min);
    expect(ruledMs(31 * min, rule)).toBe(45 * min);
    expect(ruledMs(45 * min, rule)).toBe(45 * min);
  });

  it("leaves clicks by mistake alone", () => {
    expect(ruledMs(20_000, { minMinutes: 30, roundMinutes: 0 })).toBe(20_000);
  });

  it("applies the project multiplier after the rule", () => {
    expect(billedMs(10 * min, { minMinutes: 30, roundMinutes: 0 }, 150)).toBe(
      45 * min,
    );
    expect(billedMs(60 * min, { minMinutes: 0, roundMinutes: 0 }, 100)).toBe(
      60 * min,
    );
  });

  it("reads multipliers people type", () => {
    expect(parseMultiplier("1,5")).toBe(150);
    expect(parseMultiplier(" 2 ")).toBe(200);
    expect(parseMultiplier("0")).toBeNull();
    expect(parseMultiplier("abc")).toBeNull();
  });

  it("says the rule in words", () => {
    expect(ruleText({ minMinutes: 30, roundMinutes: 15 })).toBe(
      "At least 30 min per entry, rounded up to 15 min.",
    );
    expect(ruleText({ minMinutes: 0, roundMinutes: 0 })).toBe("Real length.");
  });
});
