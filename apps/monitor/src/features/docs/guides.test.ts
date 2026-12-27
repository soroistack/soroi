import { describe, expect, it } from "vitest";
import { GUIDES } from "~/features/docs/guides";
import { PLATFORM_IDS } from "~/features/docs/platform-ids";

describe("guides", () => {
  it("has exactly one guide per platform id", () => {
    expect(GUIDES.map((guide) => guide.id).sort()).toEqual(
      [...PLATFORM_IDS].sort(),
    );
  });
});
