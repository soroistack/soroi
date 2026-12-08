import { describe, expect, it } from "vitest";
import {
  forecastShift,
  monthPace,
  remainingDays,
} from "~/features/budget/forecast";

describe("month forecast", () => {
  it("counts the rest of today as a part of a day", () => {
    expect(remainingDays("2026-12-08", 0.5)).toBe(23.5);
    expect(remainingDays("2026-02-28", 0)).toBe(1);
  });

  it("adds the running daily budgets for the days left to what was spent", () => {
    const pace = monthPace({
      budget: 300_000,
      spent: 60_000,
      activeDaily: 9_000,
      today: "2026-12-08",
      fraction: 0.5,
    });
    expect(pace.forecast).toBe(60_000 + 9_000 * 23.5);
    expect(pace.expectedByNow).toBe(Math.round((300_000 * 7.5) / 31));
    expect(pace.state).toBe("on-track");
  });

  it("warns when the forecast goes over the budget, or the spend runs ahead", () => {
    const base = { today: "2026-12-10", fraction: 0 };
    expect(
      monthPace({ ...base, budget: 100_000, spent: 10_000, activeDaily: 5_000 })
        .state,
    ).toBe("over");
    expect(
      monthPace({ ...base, budget: 100_000, spent: 50_000, activeDaily: 0 })
        .state,
    ).toBe("ahead");
    expect(
      monthPace({ ...base, budget: 0, spent: 50_000, activeDaily: 0 }).state,
    ).toBe("no-budget");
  });

  it("moves the forecast by the daily change times the days left", () => {
    expect(forecastShift(1_500, 23.5)).toBe(35_250);
    expect(forecastShift(-1_200, 10)).toBe(-12_000);
  });
});
