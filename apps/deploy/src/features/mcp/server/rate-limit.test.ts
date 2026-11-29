import { describe, expect, it } from "vitest";
import { createRateLimit } from "~/features/mcp/server/rate-limit";

describe("createRateLimit", () => {
  it("allows max requests per window and key", () => {
    const take = createRateLimit({ max: 2, windowMs: 1000 });
    expect(take("a", 0)).toBe(true);
    expect(take("a", 10)).toBe(true);
    expect(take("a", 20)).toBe(false);
    expect(take("b", 20)).toBe(true);
    expect(take("a", 1000)).toBe(true);
  });
});
