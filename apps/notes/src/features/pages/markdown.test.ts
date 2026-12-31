import { describe, expect, it } from "vitest";
import { docToMarkdown, markdownToDoc } from "~/features/pages/markdown";

const pages: Record<string, string> = { p1: "Roadmap", p2: "Ideas" };
const resolve = (ref: string) =>
  ref in pages
    ? ref
    : (Object.keys(pages).find(
        (id) => pages[id]!.toLowerCase() === ref.toLowerCase(),
      ) ?? null);
const titleOf = (id: string) => pages[id] ?? null;

const roundTrip = (markdown: string) =>
  docToMarkdown(markdownToDoc(markdown, resolve).doc, titleOf);

describe("markdownToDoc", () => {
  it("builds headings, marks, links and page links", () => {
    const { doc, missing } = markdownToDoc(
      "# Plan\n\nSee **[[roadmap]]** and [docs](https://soroi.dev) with `code`.",
      resolve,
    );
    expect(missing).toEqual([]);
    expect(doc.content?.[0]).toEqual({
      type: "heading",
      attrs: { level: 1 },
      content: [{ type: "text", text: "Plan" }],
    });
    const paragraph = doc.content?.[1]?.content ?? [];
    expect(paragraph).toContainEqual({ type: "pageLink", attrs: { id: "p1" } });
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

  it("lists page links that match no page", () => {
    expect(
      markdownToDoc("See [[Nope]] and [[Ideas]].", resolve).missing,
    ).toEqual(["Nope"]);
  });

  it("moves images out of paragraphs and caps headings at level 3", () => {
    const { doc } = markdownToDoc(
      "Before ![cat](/files/x) after\n\n##### Small",
      resolve,
    );
    expect(doc.content?.map((node) => node.type)).toEqual([
      "paragraph",
      "image",
      "paragraph",
      "heading",
    ]);
    expect(doc.content?.[3]?.attrs).toEqual({ level: 3 });
  });

  it("makes checklists, apart from the plain items next to them", () => {
    const { doc } = markdownToDoc("- [ ] Milk\n- [x] Bread\n- Plain", resolve);
    const item = (text: string) => [
      { type: "paragraph", content: [{ type: "text", text }] },
    ];
    expect(doc.content).toEqual([
      {
        type: "taskList",
        content: [
          {
            type: "taskItem",
            attrs: { checked: false },
            content: item("Milk"),
          },
          {
            type: "taskItem",
            attrs: { checked: true },
            content: item("Bread"),
          },
        ],
      },
      {
        type: "bulletList",
        content: [{ type: "listItem", content: item("Plain") }],
      },
    ]);
  });

  it("keeps tables readable as a code block", () => {
    const { doc } = markdownToDoc("| a | b |\n| - | - |\n| 1 | 2 |", resolve);
    expect(doc.content?.[0]?.type).toBe("codeBlock");
  });
});

describe("docToMarkdown", () => {
  it("round-trips the editor's blocks", () => {
    const markdown = [
      "## Week",
      "Some **bold _both_** text, ~~gone~~ and [a **link**](https://a.ee).",
      "- one\n- two\n  - nested",
      "- [ ] open\n  - nested\n- [x] done **bold**",
      "3. three\n4. four",
      "> quoted",
      "```ts\nconst a = 1;\n```",
      "---",
      "![shot](/files/abc)",
      "Links to [[Roadmap]] and [[Ideas]].",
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
    expect(docToMarkdown(doc, titleOf)).toBe("a\\*b\\_c \\[x\\]");
    expect(roundTrip("a\\*b\\_c \\[x\\]")).toBe("a\\*b\\_c \\[x\\]");
  });

  it("shows the id of a page link to a deleted page", () => {
    const doc = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "pageLink", attrs: { id: "gone" } }],
        },
      ],
    };
    expect(docToMarkdown(doc, titleOf)).toBe("[[gone]]");
  });
});
