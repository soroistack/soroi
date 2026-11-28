import { describe, expect, it } from "vitest";
import { unpaidStage } from "~/features/billing/unpaid-stage";

const DAY = 24 * 60 * 60 * 1000;
const since = new Date("2026-10-01T12:00:00Z");
const after = (days: number) => new Date(since.getTime() + days * DAY);

describe("unpaid stage", () => {
  it("is none without an unpaid invoice", () => {
    expect(unpaidStage(null, after(100))).toBe("none");
  });

  it.each([
    [0, "past_due"],
    [6.99, "past_due"],
    [7, "blocked"],
    [13.99, "blocked"],
    [14, "power_off"],
    [29.99, "power_off"],
    [30, "delete"],
    [365, "delete"],
  ] as const)("after %s days it is %s", (days, stage) => {
    expect(unpaidStage(since, after(days))).toBe(stage);
  });
});
