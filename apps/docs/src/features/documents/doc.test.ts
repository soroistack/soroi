import { describe, expect, it } from "vitest";
import { docFiles, docText, fileIdOf } from "~/features/documents/doc";

const B = "22222222-2222-4222-8222-222222222222";

const cell = (text: string) => ({
  type: "tableCell",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

const doc = {
  type: "doc",
  content: [
    {
      type: "heading",
      attrs: { level: 1 },
      content: [{ type: "text", text: "Offer" }],
    },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Price " },
        { type: "text", text: "today", marks: [{ type: "bold" }] },
      ],
    },
    {
      type: "table",
      content: [{ type: "tableRow", content: [cell("Tyres"), cell("80 €")] }],
    },
    { type: "pageBreak" },
    { type: "image", attrs: { src: `/files/${B}` } },
    { type: "image", attrs: { src: "https://example.com/cat.png" } },
  ],
};

describe("docText", () => {
  it("puts each block and table cell on its own line", () => {
    expect(docText(doc)).toBe("Offer\nPrice today\nTyres\n80 €");
  });

  it("returns an empty string for an empty doc", () => {
    expect(docText({ type: "doc", content: [] })).toBe("");
  });
});

describe("docFiles", () => {
  it("lists only uploaded images", () => {
    expect(docFiles(doc)).toEqual([B]);
    expect(fileIdOf("https://example.com/cat.png")).toBeNull();
  });
});
