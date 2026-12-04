import { describe, expect, it } from "vitest";
import { normalize } from "~/features/doc/doc";
import { plainDoc, plainText } from "~/features/doc/plain";

describe("plain text pages", () => {
  it("keeps paragraphs and empty lines through the round trip", () => {
    const text = "Milk\n\nBread and butter";
    expect(plainText(plainDoc(text))).toBe(text);
  });

  it("treats a new page as empty text", () => {
    expect(plainText({ type: "doc" })).toBe("");
    expect(normalize(plainDoc(""))).toEqual(normalize({ type: "doc" }));
  });

  it("refuses pages with formatting", () => {
    const bold = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Hi", marks: [{ type: "bold" }] }],
        },
      ],
    };
    const heading = {
      type: "doc",
      content: [
        { type: "heading", content: [{ type: "text", text: "Title" }] },
      ],
    };
    const link = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "pageLink", attrs: { id: "a" } }],
        },
      ],
    };
    expect(plainText(bold)).toBeNull();
    expect(plainText(heading)).toBeNull();
    expect(plainText(link)).toBeNull();
  });
});
