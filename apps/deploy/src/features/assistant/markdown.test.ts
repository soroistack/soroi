import { describe, expect, it } from "vitest";
import { parseInline, parseMarkdown } from "~/features/assistant/markdown";

describe("assistant markdown", () => {
  it("parses paragraphs, lists and code", () => {
    expect(
      parseMarkdown(
        "Hello **you**.\n\n- one\n- `two`\n\n1. first\n\n```\nls -la\n```",
      ),
    ).toEqual([
      {
        type: "paragraph",
        inlines: [
          { type: "text", text: "Hello " },
          { type: "strong", text: "you" },
          { type: "text", text: "." },
        ],
      },
      {
        type: "list",
        ordered: false,
        items: [
          [{ type: "text", text: "one" }],
          [{ type: "code", text: "two" }],
        ],
      },
      {
        type: "list",
        ordered: true,
        items: [[{ type: "text", text: "first" }]],
      },
      { type: "code", text: "ls -la" },
    ]);
  });

  it("keeps unsafe links as plain text", () => {
    expect(parseInline("[x](javascript:alert(1))")).not.toContainEqual(
      expect.objectContaining({ type: "link" }),
    );
    expect(parseInline("[open](/servers/1)")).toEqual([
      { type: "link", text: "open", href: "/servers/1" },
    ]);
    expect(parseInline("[x](//evil.test)")).toEqual([
      { type: "text", text: "x" },
    ]);
  });

  it("never produces HTML", () => {
    expect(parseInline("<img src=x onerror=alert(1)>")).toEqual([
      { type: "text", text: "<img src=x onerror=alert(1)>" },
    ]);
  });
});
