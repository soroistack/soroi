import type { DocMark, DocNode } from "~/features/documents/doc";
import { Packer } from "docx";
import mammoth from "mammoth";
import { describe, expect, it } from "vitest";
import { docToDocx, hexColor } from "~/features/documents/docx-export";

// A 1x1 transparent PNG.
const PNG = Uint8Array.from(
  atob(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  ),
  (c) => c.charCodeAt(0),
);

const text = (value: string, marks?: DocMark[]): DocNode => ({
  type: "text",
  text: value,
  ...(marks ? { marks } : {}),
});

const doc: DocNode = {
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 1 }, content: [text("Offer")] },
    {
      type: "paragraph",
      attrs: { textAlign: "center" },
      content: [
        text("Bold", [{ type: "bold" }]),
        text(" and red", [
          { type: "textStyle", attrs: { color: "#c00", fontSize: "14pt" } },
        ]),
        text(" link", [{ type: "link", attrs: { href: "https://soroi.dev" } }]),
      ],
    },
    {
      type: "orderedList",
      content: [
        {
          type: "listItem",
          content: [{ type: "paragraph", content: [text("First")] }],
        },
        {
          type: "listItem",
          content: [{ type: "paragraph", content: [text("Second")] }],
        },
      ],
    },
    {
      type: "table",
      content: [
        {
          type: "tableRow",
          content: [
            {
              type: "tableHeader",
              content: [{ type: "paragraph", content: [text("Item")] }],
            },
            {
              type: "tableHeader",
              content: [{ type: "paragraph", content: [text("Price")] }],
            },
          ],
        },
        {
          type: "tableRow",
          content: [
            {
              type: "tableCell",
              content: [{ type: "paragraph", content: [text("Tyres")] }],
            },
            {
              type: "tableCell",
              content: [{ type: "paragraph", content: [text("80 €")] }],
            },
          ],
        },
      ],
    },
    { type: "pageBreak" },
    { type: "image", attrs: { src: "/files/a", width: 2000 } },
    { type: "image", attrs: { src: "/files/missing" } },
  ],
};

describe("docToDocx", () => {
  it("writes a Word file that reads back with the same text", async () => {
    const loaded: string[] = [];
    const word = await docToDocx(doc, {
      title: "Offer",
      pageSize: "a4",
      loadImage: async (src) => {
        loaded.push(src);
        return src === "/files/a"
          ? { data: PNG, type: "png", width: 1, height: 1 }
          : null;
      },
    });
    const buffer = await Packer.toBuffer(word);
    const { value: html } = await mammoth.convertToHtml({ buffer });

    expect(loaded.sort()).toEqual(["/files/a", "/files/missing"]);
    expect(html).toContain("<h1>Offer</h1>");
    expect(html).toContain("<strong>Bold</strong>");
    expect(html).toContain('<a href="https://soroi.dev">');
    expect(html).toContain("<ol><li>First</li><li>Second</li></ol>");
    expect(html).toContain("<table>");
    expect(html).toContain("80 €");
    expect(html.match(/<img /g)).toHaveLength(1);
  });
});

describe("hexColor", () => {
  it("reads hex and rgb colours", () => {
    expect(hexColor("#C00")).toBe("cc0000");
    expect(hexColor("#12abef")).toBe("12abef");
    expect(hexColor("rgb(255, 0, 16)")).toBe("ff0010");
    expect(hexColor("red")).toBeUndefined();
  });
});
