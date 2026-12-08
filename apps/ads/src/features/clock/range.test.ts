import { describe, expect, it } from "vitest";
import { previousDays } from "~/features/clock/range";

describe("previous period", () => {
  it("takes the same number of days just before the range", () => {
    expect(previousDays("7d", "2026-12-09")).toEqual({
      from: "2026-11-26",
      to: "2026-12-02",
    });
  });

  it("compares this month with last month up to the same day", () => {
    expect(previousDays("month", "2026-12-09")).toEqual({
      from: "2026-11-01",
      to: "2026-11-09",
    });
    expect(previousDays("month", "2026-03-31")).toEqual({
      from: "2026-02-01",
      to: "2026-02-28",
    });
  });

  it("has nothing to compare today with", () => {
    expect(previousDays("today", "2026-12-09")).toBeNull();
  });
});
