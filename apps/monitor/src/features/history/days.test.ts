import { describe, expect, it } from "vitest";
import { dayBars, formatUptime, uptimeOf } from "~/features/history/days";

const row = (
  day: string,
  values: Partial<Parameters<typeof dayBars>[0][number]>,
) => ({
  day,
  checks: 0,
  down: 0,
  degraded: 0,
  maintenance: 0,
  responseMsTotal: 0,
  responses: 0,
  ...values,
});

describe("uptimeOf", () => {
  it("leaves maintenance checks out", () => {
    expect(
      uptimeOf([row("2026-12-01", { checks: 100, down: 5, maintenance: 50 })]),
    ).toBe(0.9);
  });

  it("has no value without checks", () => {
    expect(uptimeOf([])).toBeNull();
  });
});

describe("dayBars", () => {
  it("ends today and marks the worst state of each day", () => {
    const bars = dayBars(
      [
        row("2026-12-08", { checks: 10 }),
        row("2026-12-07", { checks: 10, degraded: 1 }),
        row("2026-12-06", { checks: 10, down: 1, maintenance: 2 }),
      ],
      "2026-12-08",
      4,
    );
    expect(bars.map((bar) => [bar.day, bar.state])).toEqual([
      ["2026-12-05", "none"],
      ["2026-12-06", "down"],
      ["2026-12-07", "degraded"],
      ["2026-12-08", "operational"],
    ]);
  });
});

describe("formatUptime", () => {
  it("never rounds downtime up to 100%", () => {
    expect(formatUptime(0.99999)).toBe("99.99%");
    expect(formatUptime(1)).toBe("100%");
  });
});
