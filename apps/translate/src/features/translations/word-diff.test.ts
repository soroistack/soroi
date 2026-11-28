import { describe, expect, it } from "vitest";
import { wordDiff } from "~/features/translations/word-diff";

describe("wordDiff", () => {
  it("marks changed words and keeps the rest", () => {
    expect(wordDiff("Pay with card", "Pay now with card")).toEqual([
      { type: "same", text: "Pay " },
      { type: "added", text: "now " },
      { type: "same", text: "with card" },
    ]);
  });

  it("shows a replaced word as removed then added", () => {
    expect(wordDiff("Osta kohe", "Maksa kohe")).toEqual([
      { type: "removed", text: "Osta" },
      { type: "added", text: "Maksa" },
      { type: "same", text: " kohe" },
    ]);
  });

  it("handles empty texts", () => {
    expect(wordDiff("", "Uus")).toEqual([{ type: "added", text: "Uus" }]);
    expect(wordDiff("Vana", "")).toEqual([{ type: "removed", text: "Vana" }]);
  });
});
