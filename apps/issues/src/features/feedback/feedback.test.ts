import { describe, expect, it } from "vitest";
import { feedbackTitle } from "~/features/feedback/feedback";

describe("feedbackTitle", () => {
  it("takes the first line", () => {
    expect(feedbackTitle("  Export  fails \nIt says 500.")).toBe(
      "Export fails",
    );
  });

  it("cuts a long line at a word", () => {
    const title = feedbackTitle("The export button does nothing ".repeat(5));
    expect(title).toBe(
      "The export button does nothing The export button does nothing The export button…",
    );
  });
});
