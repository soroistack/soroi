import { describe, expect, it } from "vitest";
import { nextState } from "~/features/checks/next-state";

describe("nextState", () => {
  it("keeps the old state after one failed check", () => {
    expect(nextState({ state: "operational", failStreak: 0 }, "fail")).toEqual({
      state: "operational",
      failStreak: 1,
    });
  });

  it("goes down after two failed checks in a row", () => {
    expect(nextState({ state: "operational", failStreak: 1 }, "fail")).toEqual({
      state: "down",
      failStreak: 2,
    });
  });

  it("is degraded on a slow answer and resets the streak", () => {
    expect(nextState({ state: "down", failStreak: 5 }, "slow")).toEqual({
      state: "degraded",
      failStreak: 0,
    });
  });

  it("recovers on one good check", () => {
    expect(nextState({ state: "down", failStreak: 3 }, "up")).toEqual({
      state: "operational",
      failStreak: 0,
    });
  });
});
