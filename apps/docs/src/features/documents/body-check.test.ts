import { createDocument, getSchema } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import { bodyProblem, editorContent } from "~/features/documents/body-check";
import { documentExtensions } from "~/features/documents/editor-extensions";
import { markdownToDoc } from "~/features/documents/markdown";

describe("bodyProblem", () => {
  it("accepts what the Markdown converter makes", () => {
    const body = markdownToDoc(
      "# Offer\n\n| A | B |\n| - | - |\n| 1 |  |\n\n\\pagebreak\n\n![x](/files/a)",
    );
    expect(bodyProblem(body)).toBeNull();
    expect(bodyProblem({ type: "doc", content: [] })).toBeNull();
  });

  it("rejects empty text and unknown nodes", () => {
    const empty = {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "" }] }],
    };
    expect(bodyProblem(empty)).toMatch(/Empty text/);
    expect(
      bodyProblem({ type: "doc", content: [{ type: "pageLink" }] }),
    ).toMatch(/pageLink/);
  });
});

describe("editorContent", () => {
  const schema = getSchema(documentExtensions());
  const open = (body: Parameters<typeof editorContent>[0]) =>
    createDocument(
      editorContent(body),
      schema,
      {},
      { errorOnInvalidContent: true },
    );

  it("opens a new document with no blocks", () => {
    expect(() => open({ type: "doc", content: [] })).not.toThrow();
    expect(() => open({ type: "doc" })).not.toThrow();
  });

  it("keeps a body with blocks as it is", () => {
    const body = markdownToDoc("# Offer\n\nText");
    expect(editorContent(body)).toBe(body);
    expect(() => open(body)).not.toThrow();
  });
});
