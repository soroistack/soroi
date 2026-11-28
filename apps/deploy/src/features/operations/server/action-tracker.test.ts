import { describe, expect, it } from "vitest";
import { nextPollDelayMs } from "~/features/operations/server/action-tracker";

describe("nextPollDelayMs", () => {
  it("backs off from 1 s to at most 10 s", () => {
    expect([0, 1, 2, 3, 4, 5, 50].map(nextPollDelayMs)).toEqual([
      1000, 2000, 4000, 8000, 10_000, 10_000, 10_000,
    ]);
  });

  it("treats a negative count as the first poll", () => {
    expect(nextPollDelayMs(-1)).toBe(1000);
  });
});
