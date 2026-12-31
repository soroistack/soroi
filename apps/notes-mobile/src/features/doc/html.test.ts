import type { DocNode } from "~/features/doc/doc";
import type { Refs } from "~/features/doc/html";
import { describe, expect, it } from "vitest";
import { normalize } from "~/features/doc/doc";
import {
  decode,
  docToHtml,
  editableHtml,
  htmlToDoc,
  imageText,
  visibleText,
} from "~/features/doc/html";

const A = "11111111-1111-4111-8111-111111111111";

const refs: Refs = {
  title: (id) => (id === A ? "Roadmap" : ""),
  uri: (src) => `file:///cache${src}`,
  src: (uri) => uri.replace("file:///cache", ""),
  size: () => ({ width: 320, height: 200 }),
};

const text = (t: string, ...marks: string[]) => ({
  type: "text",
  text: t,
  ...(marks.length ? { marks: marks.map((type) => ({ type })) } : {}),
});
const p = (...content: DocNode[]) => ({
  type: "paragraph",
  ...(content.length ? { content } : {}),
});
const doc = (...content: DocNode[]): DocNode => ({ type: "doc", content });

const link = {
  type: "text",
  text: "docs",
  marks: [
    {
      type: "link",
      attrs: {
        href: "https://soroi.dev",
        target: "_blank",
        rel: "noopener noreferrer nofollow",
        class: null,
      },
    },
    { type: "bold" },
  ],
};

const rich = doc(
  { type: "heading", attrs: { level: 1 }, content: [text("Plan")] },
  p(
    text("plain "),
    text("bold", "bold"),
    text(" & "),
    text("both", "bold", "italic"),
    text("  two  spaces"),
  ),
  p(text("see "), { type: "pageLink", attrs: { id: A } }, text(" and "), link),
  p(),
  {
    type: "bulletList",
    content: [
      { type: "listItem", content: [p(text("one"))] },
      { type: "listItem", content: [p(text("two", "strike"))] },
    ],
  },
  {
    type: "taskList",
    content: [
      {
        type: "taskItem",
        attrs: { checked: true },
        content: [p(text("done", "bold"))],
      },
      { type: "taskItem", attrs: { checked: false }, content: [p()] },
    ],
  },
  {
    type: "orderedList",
    attrs: { start: 1, type: null },
    content: [{ type: "listItem", content: [p(text("first"))] }],
  },
  { type: "blockquote", content: [p(text("quoted")), p(text("more", "code"))] },
  {
    type: "codeBlock",
    attrs: { language: null },
    content: [{ type: "text", text: "a < b\n\n  c" }],
  },
  {
    type: "image",
    attrs: {
      src: "/files/x",
      alt: null,
      title: null,
      width: null,
      height: null,
    },
  },
  p(text("Hääl ja 🦊")),
);

describe("editor html", () => {
  it("keeps every supported block and mark through the round trip", () => {
    const html = editableHtml(rich, refs);
    expect(html).not.toBeNull();
    expect(normalize(htmlToDoc(html!, refs))).toEqual(normalize(rich));
  });

  it("writes the dialect the editor reads", () => {
    const html = docToHtml(
      doc(p(text("a  b")), { type: "pageLink", attrs: { id: A } }),
      refs,
    );
    expect(html).toContain("<p>a&nbsp; b</p>");
    expect(docToHtml(doc(), refs)).toBe("<html>\n<p></p>\n</html>");
    expect(docToHtml(doc(p(), p(text("x"))), refs)).toBe(
      "<html>\n<br>\n<p>x</p>\n</html>",
    );
  });

  it("reads what the Android editor writes", () => {
    const html =
      '<html>\n<h2>T&#246;&#246;</h2>\n<p><b><i>x</i></b>&nbsp;&nbsp; y <mention text="Roadmap" indicator="[[" id="' +
      A +
      '">Roadmap</mention></p>\n<br>\n<ul data-type="checkbox">\n<li checked>done</li>\n</ul>\n<p>a<img src="file:///cache/files/y" width="10" height="10"/>b</p>\n</html>';
    expect(normalize(htmlToDoc(html, refs))).toEqual(
      normalize(
        doc(
          { type: "heading", attrs: { level: 2 }, content: [text("Töö")] },
          p(text("x", "bold", "italic"), text("   y "), {
            type: "pageLink",
            attrs: { id: A },
          }),
          p(),
          {
            type: "taskList",
            content: [
              {
                type: "taskItem",
                attrs: { checked: true },
                content: [p(text("done"))],
              },
            ],
          },
          p(text("a")),
          { type: "image", attrs: { src: "/files/y" } },
          p(text("b")),
        ),
      ),
    );
  });

  it("keeps the alt text of web images", () => {
    const page = doc(p(text("Route")), {
      type: "image",
      attrs: { src: "/files/map", alt: "Map of the route" },
    });
    const withText = { ...refs, image: imageText(page) };
    const html = editableHtml(page, withText);
    expect(html).not.toBeNull();
    expect(normalize(htmlToDoc(html!, withText))).toEqual(normalize(page));
  });

  it("keeps a new page empty", () => {
    expect(normalize(htmlToDoc("<html>\n<p></p>\n</html>", refs))).toEqual({
      type: "doc",
    });
  });

  it("opens pages with blocks the editor lacks as read-only", () => {
    const nested = doc({
      type: "bulletList",
      content: [
        {
          type: "listItem",
          content: [
            p(text("a")),
            {
              type: "bulletList",
              content: [{ type: "listItem", content: [p(text("b"))] }],
            },
          ],
        },
      ],
    });
    expect(editableHtml(nested, refs)).toBeNull();
    expect(
      editableHtml(doc(p(text("a"), { type: "hardBreak" }, text("b"))), refs),
    ).toBeNull();
    expect(editableHtml(doc({ type: "horizontalRule" }), refs)).toBeNull();
    expect(
      editableHtml(
        doc({
          type: "orderedList",
          attrs: { start: 3 },
          content: [{ type: "listItem", content: [p(text("c"))] }],
        }),
        refs,
      ),
    ).toBeNull();
    expect(
      editableHtml(
        doc({
          type: "codeBlock",
          attrs: { language: "rust" },
          content: [{ type: "text", text: "x" }],
        }),
        refs,
      ),
    ).toBeNull();
  });

  it("counts the characters the editor shows, for the cursor", () => {
    const html = docToHtml(
      doc(
        p(text("a & b")),
        p(),
        {
          type: "taskList",
          content: [
            {
              type: "taskItem",
              attrs: { checked: false },
              content: [p(text("milk", "bold"))],
            },
          ],
        },
        { type: "image", attrs: { src: "/files/x" } },
      ),
      refs,
    );
    expect(visibleText(html)).toBe("a & b\n\nmilk\n#");
  });

  it("decodes entities", () => {
    expect(decode("&lt;a&gt; &amp; &quot;&#x1F98A;&#160;")).toBe('<a> & "🦊 ');
  });
});
