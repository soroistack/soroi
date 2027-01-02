import { getSchema } from "@tiptap/core";
import { MarkdownManager } from "@tiptap/markdown";
import { describe, expect, it } from "vitest";
import { contentExtensions } from "~/features/editor/editor-extensions";

const markdown = new MarkdownManager({ extensions: contentExtensions });
const roundTrip = (text: string) =>
  markdown.serialize(markdown.parse(text)).trim();

describe("editor Markdown", () => {
  it("turns task list items into checkboxes and back", () => {
    const doc = markdown.parse(
      "- [ ] Pick one option\n- [x] Confirm the handle",
    );
    expect(doc.content?.[0]?.type).toBe("taskList");
    expect(doc.content?.[0]?.content?.[1]?.attrs?.checked).toBe(true);
    expect(roundTrip("- [ ] Pick one option\n- [x] Confirm the handle")).toBe(
      "- [ ] Pick one option\n- [x] Confirm the handle",
    );
  });

  it("keeps headings, lists, code, links and tables", () => {
    const text = [
      "## Scope",
      "",
      "* **Email:** send API, `SES` and [docs](https://example.com).",
      "* Numbered:",
      "",
      "1. First",
      "2. Second",
      "",
      "| Provider | Notes |",
      "| --- | --- |",
      "| **Messente** | Estonian |",
      "",
      "```ts",
      "const x = 1;",
      "```",
    ].join("\n");
    const out = roundTrip(text);
    for (const part of [
      "## Scope",
      "**Email:**",
      "`SES`",
      "[docs](https://example.com)",
      "1. First",
      "| Provider",
      "**Messente**",
      "```ts\nconst x = 1;\n```",
    ]) {
      expect(out).toContain(part);
    }
    // A second pass changes nothing, so opening and saving a description never drifts it.
    expect(roundTrip(out)).toBe(out);
  });

  it("keeps images alone on a line, between words and in lists", () => {
    const schema = getSchema(contentExtensions);
    for (const text of [
      "![](/files/a)",
      "one\n\n![](/files/a)\n\n![](/files/b)\n\ntwo",
      "before ![shot](/files/a) after",
      "- [ ] ![](/files/a)\n- [x] done",
    ]) {
      schema.nodeFromJSON(markdown.parse(text)).check();
      expect(roundTrip(text)).toBe(text);
    }
  });
});
