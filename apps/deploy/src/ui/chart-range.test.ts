import { describe, expect, it } from "vitest";
import { chartRange } from "~/ui/chart-range";

describe("chartRange", () => {
  it("spans the values, or the given bounds", () => {
    expect(chartRange([3, 9, 5])).toEqual({ low: 3, high: 9, range: 6 });
    expect(chartRange([3, 9], { min: 0, max: 100 })).toEqual({
      low: 0,
      high: 100,
      range: 100,
    });
  });

  it("stays finite without points", () => {
    expect(chartRange([], { min: 0 })).toEqual({ low: 0, high: 0, range: 1 });
    expect(chartRange([])).toEqual({ low: 0, high: 0, range: 1 });
    expect(chartRange([], { min: 0, max: 100 }).high).toBe(100);
  });

  it("keeps a flat line off a zero range", () => {
    expect(chartRange([4, 4]).range).toBe(1);
  });
});
