import { describe, expect, it } from "vitest";
import { snap } from "~/features/tweak/tweak-dom";

describe("snap", () => {
  it("rounds to the 4 px grid unless free", () => {
    expect(snap(13, false)).toBe(12);
    expect(snap(14, false)).toBe(16);
    expect(snap(13.4, true)).toBe(13);
    expect(snap(-6, false)).toBe(0);
  });
});
