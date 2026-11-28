import { describe, expect, it } from "vitest";
import { usageCostMillicents } from "~/features/assistant/server/model-prices";

describe("assistant cost", () => {
  it("prices tokens in millicents and rounds up", () => {
    // 1M input tokens of Sonnet 5.5 cost 200 cents.
    expect(
      usageCostMillicents("claude-sonnet-5-5", {
        inputTokens: 1_000_000,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
      }),
    ).toBe(200_000);
    expect(
      usageCostMillicents("claude-sonnet-5-5", {
        inputTokens: 1,
        outputTokens: 1,
        cacheReadTokens: 1,
        cacheWriteTokens: 1,
      }),
    ).toBe(2);
  });

  it("charges an unknown model at the highest price", () => {
    const usage = {
      inputTokens: 1000,
      outputTokens: 1000,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
    };
    expect(usageCostMillicents("claude-unknown", usage)).toBeGreaterThanOrEqual(
      usageCostMillicents("claude-fable-5-1", usage),
    );
  });
});
