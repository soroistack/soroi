import { describe, expect, it } from "vitest";
import { isEmptyQuery, parseQuery } from "~/features/search/query";

describe("parseQuery", () => {
  it("splits years, months, kinds and favorites from words", () => {
    expect(parseQuery("Beach 2024 July videos favorites")).toEqual({
      words: ["beach"],
      years: [2024],
      months: [7],
      kind: "video",
      favorite: true,
    });
  });

  it("reads short month names but not other short words", () => {
    expect(parseQuery("dec dog").months).toEqual([12]);
    expect(parseQuery("dec dog").words).toEqual(["dog"]);
    expect(parseQuery("ma").words).toEqual(["ma"]);
  });

  it("knows an empty query", () => {
    expect(isEmptyQuery(parseQuery("  , "))).toBe(true);
    expect(isEmptyQuery(parseQuery("photos"))).toBe(false);
  });
});
