import { describe, expect, test } from "vitest";
import { combine } from "~/features/checks/checks";

describe("combine", () => {
  test("any failure or error wins, then pending, then success", () => {
    expect(combine([])).toBe("");
    expect(combine(["success", "success"])).toBe("success");
    expect(combine(["success", "pending"])).toBe("pending");
    expect(combine(["pending", "error"])).toBe("failure");
    expect(combine(["failure", "success"])).toBe("failure");
  });
});
