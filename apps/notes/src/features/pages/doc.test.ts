import { describe, expect, it } from "vitest";
import { docFiles, docLinks, docText } from "~/features/pages/doc";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

const doc = {
  type: "doc",
  content: [
    {
      type: "heading",
      attrs: { level: 1 },
      content: [{ type: "text", text: "Trip" }],
    },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "See " },
        { type: "pageLink", attrs: { id: A } },
        { type: "text", text: " and ", marks: [{ type: "bold" }] },
        { type: "pageLink", attrs: { id: B } },
        { type: "pageLink", attrs: { id: A } },
      ],
    },
    {
      type: "bulletList",
      content: [
        {
          type: "listItem",
          content: [
            { type: "paragraph", content: [{ type: "text", text: "Tent" }] },
          ],
        },
      ],
    },
    { type: "image", attrs: { src: `/files/${B}` } },
    { type: "image", attrs: { src: "https://example.com/cat.png" } },
  ],
};

describe("docText", () => {
  it("puts each block on its own line", () => {
    expect(docText(doc)).toBe("Trip\nSee  and\nTent");
  });

  it("returns an empty string for an empty doc", () => {
    expect(docText({ type: "doc", content: [] })).toBe("");
  });
});

describe("docLinks", () => {
  it("lists each linked page once", () => {
    expect(docLinks(doc)).toEqual([A, B]);
  });
});

describe("docFiles", () => {
  it("lists only uploaded images", () => {
    expect(docFiles(doc)).toEqual([B]);
  });
});
