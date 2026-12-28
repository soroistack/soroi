import { describe, expect, it } from "vitest";
import {
  docToMarkdown,
  importMarkdown,
  markdownToDoc,
} from "~/features/documents/markdown";

const roundTrip = (markdown: string) => docToMarkdown(markdownToDoc(markdown));

describe("markdownToDoc", () => {
  it("builds headings, marks and links", () => {
    const doc = markdownToDoc(
      "# Plan\n\nSee [docs](https://soroi.dev) with `code`.",
    );
    expect(doc.content?.[0]).toEqual({
      type: "heading",
      attrs: { level: 1 },
      content: [{ type: "text", text: "Plan" }],
    });
    const paragraph = doc.content?.[1]?.content ?? [];
    expect(paragraph).toContainEqual({
      type: "text",
      text: "docs",
      marks: [{ type: "link", attrs: { href: "https://soroi.dev" } }],
    });
    expect(paragraph).toContainEqual({
      type: "text",
      text: "code",
      marks: [{ type: "code" }],
    });
  });

  it("moves images out of paragraphs and caps headings at level 4", () => {
    const doc = markdownToDoc("Before ![cat](/files/x) after\n\n##### Small");
    expect(doc.content?.map((node) => node.type)).toEqual([
      "paragraph",
      "image",
      "paragraph",
      "heading",
    ]);
    expect(doc.content?.[3]?.attrs).toEqual({ level: 4 });
  });

  it("builds a table with a header row and aligned cells", () => {
    const doc = markdownToDoc("| Item | Price |\n| - | -: |\n| Tyres | 80 |");
    const table = doc.content?.[0];
    expect(table?.type).toBe("table");
    expect(table?.content?.map((row) => row.content?.[0]?.type)).toEqual([
      "tableHeader",
      "tableCell",
    ]);
    expect(table?.content?.[1]?.content?.[1]?.content?.[0]?.attrs).toEqual({
      textAlign: "right",
    });
  });

  it("reads a page break", () => {
    const doc = markdownToDoc("One\n\n\\pagebreak\n\nTwo");
    expect(doc.content?.map((node) => node.type)).toEqual([
      "paragraph",
      "pageBreak",
      "paragraph",
    ]);
  });
});

describe("docToMarkdown", () => {
  it("round-trips the editor's blocks", () => {
    const markdown = [
      "## Week",
      "Some **bold _both_** text, ~~gone~~ and [a **link**](https://a.ee).",
      "- one\n- two\n  - nested",
      "3. three\n4. four",
      "> quoted",
      "```ts\nconst a = 1;\n```",
      "---",
      "| Item | Price |\n| --- | --- |\n| Tyres | 80 |",
      "\\pagebreak",
      "![shot](/files/abc)",
    ].join("\n\n");
    expect(roundTrip(markdown)).toBe(markdown);
  });

  it("escapes Markdown characters in plain text", () => {
    const doc = {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "a*b_c [x]" }] },
      ],
    };
    expect(docToMarkdown(doc)).toBe("a\\*b\\_c \\[x\\]");
    expect(roundTrip("a\\*b\\_c \\[x\\]")).toBe("a\\*b\\_c \\[x\\]");
  });
});

describe("importMarkdown", () => {
  it("takes the title from the file name and drops images next to the file", async () => {
    const file = new File(
      ["# Notes\n\n![shot](shot.png)\n\n![logo](https://soroi.dev/logo.png)"],
      "meeting notes.md",
    );
    const { title, body } = await importMarkdown(file);
    expect(title).toBe("meeting notes");
    expect(body.content?.map((node) => node.type)).toEqual([
      "heading",
      "image",
    ]);
    expect(body.content?.[1]?.attrs?.src).toBe("https://soroi.dev/logo.png");
  });
});
