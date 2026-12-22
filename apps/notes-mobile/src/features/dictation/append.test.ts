import { describe, expect, it } from "vitest";
import { appendText } from "~/features/dictation/append";

const p = (text?: string) =>
  text
    ? { type: "paragraph", content: [{ type: "text", text }] }
    : { type: "paragraph" };

describe("appendText", () => {
  it("adds a paragraph and fills an empty last one", () => {
    expect(appendText({ type: "doc", content: [p("Hi")] }, "buy milk")).toEqual(
      { type: "doc", content: [p("Hi"), p("Buy milk")] },
    );
    expect(appendText({ type: "doc", content: [p()] }, "x")).toEqual({
      type: "doc",
      content: [p("X")],
    });
  });

  it("keeps the doc when nothing was heard", () => {
    const doc = { type: "doc", content: [p("Hi")] };
    expect(appendText(doc, "  ")).toBe(doc);
  });
});
