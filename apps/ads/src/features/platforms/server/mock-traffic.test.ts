import { describe, expect, it } from "vitest";
import { dayTraffic } from "~/features/platforms/server/mock-traffic";

const profile = {
  id: "c1",
  dailyBudget: 3_000,
  cpc: 85,
  ctrBp: 650,
  resultBp: 900,
};

describe("mock traffic", () => {
  it("gives the same numbers for the same campaign and day", () => {
    expect(dayTraffic(profile, "2026-12-01")).toEqual(
      dayTraffic(profile, "2026-12-01"),
    );
  });

  it("never spends more than the daily budget", () => {
    for (let day = 1; day <= 28; day++) {
      const date = `2026-02-${String(day).padStart(2, "0")}`;
      expect(dayTraffic(profile, date).spend).toBeLessThanOrEqual(
        profile.dailyBudget,
      );
    }
  });

  it("scales today by the part of the day that passed", () => {
    const full = dayTraffic(profile, "2026-12-08");
    const half = dayTraffic(profile, "2026-12-08", 0.5);
    expect(Math.abs(half.spend - full.spend / 2)).toBeLessThanOrEqual(1);
  });
});
