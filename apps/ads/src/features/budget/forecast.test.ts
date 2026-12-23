import { describe, expect, it } from "vitest";
import {
  monthPace,
  remainingDays,
  runningDays,
} from "~/features/budget/forecast";

describe("month forecast", () => {
  it("counts the rest of today as a part of a day", () => {
    expect(remainingDays("2026-12-08", 0.5)).toBe(23.5);
    expect(remainingDays("2026-02-28", 0)).toBe(1);
  });

  it("counts a campaign only while it runs in the month", () => {
    const left = (startDay: string, endDay: string | null, today: string) =>
      runningDays({ startDay, endDay }, "2026-12-08", today, 0.5);
    expect(left("2026-11-01", null, "2026-12-08")).toBe(23.5);
    expect(left("2026-12-06", "2026-12-10", "2026-12-08")).toBe(2.5);
    expect(left("2026-12-01", "2026-12-07", "2026-12-08")).toBe(0);
    expect(left("2026-12-30", null, "2026-12-08")).toBe(2);
    expect(left("2027-01-05", null, "2026-12-08")).toBe(0);
  });

  it("adds what campaigns can still spend to what was spent", () => {
    const pace = monthPace({
      budget: 300_000,
      spent: 60_000,
      activeDaily: 9_000,
      remaining: 9_000 * 23.5,
      today: "2026-12-08",
      fraction: 0.5,
    });
    expect(pace.forecast).toBe(60_000 + 9_000 * 23.5);
    expect(pace.expectedByNow).toBe(Math.round((300_000 * 7.5) / 31));
    expect(pace.state).toBe("on-track");
  });

  it("warns when the forecast goes over the budget, or the spend runs ahead", () => {
    const base = { today: "2026-12-10", fraction: 0, activeDaily: 0 };
    expect(
      monthPace({ ...base, budget: 100_000, spent: 10_000, remaining: 110_000 })
        .state,
    ).toBe("over");
    expect(
      monthPace({ ...base, budget: 100_000, spent: 50_000, remaining: 0 })
        .state,
    ).toBe("ahead");
    expect(
      monthPace({ ...base, budget: 0, spent: 50_000, remaining: 0 }).state,
    ).toBe("no-budget");
  });
});
