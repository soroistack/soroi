import type { JSONContent } from "@tiptap/core";
import type { EditorView } from "@tiptap/pm/view";
import { getSchema } from "@tiptap/core";
import { MarkdownManager } from "@tiptap/markdown";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import { afterEach, describe, expect, it, vi } from "vitest";
import { contentExtensions } from "~/features/editor/editor-extensions";
import { insertFiles, pastedFiles } from "~/features/editor/insert-files";
import { uploadFile } from "~/features/files/upload-file";

const schema = getSchema(contentExtensions);
const png = (name: string) => new File(["x"], name, { type: "image/png" });
const upload = (name: string) => () => uploadFile(png(name));

// An editor with one paragraph, and an upload that answers with the file name.
function editorWith(text: string, whileUploading?: (view: EditorView) => void) {
  const view = {
    state: EditorState.create({
      doc: schema.node("doc", null, [
        schema.node("paragraph", null, [schema.text(text)]),
      ]),
    }),
    isDestroyed: false,
    dispatch(tr: EditorState["tr"]) {
      view.state = view.state.apply(tr);
    },
  } as unknown as EditorView;
  vi.stubGlobal("fetch", (_: string, init: { body: FormData }) => {
    whileUploading?.(view);
    const { name } = init.body.get("file") as File;
    return Promise.resolve(
      Response.json({ url: `/files/${name}`, name: null }),
    );
  });
  return view;
}

const textOf = (view: EditorView) => {
  const parts: string[] = [];
  view.state.doc.descendants((node) => {
    if (node.isText) parts.push(node.text ?? "");
    if (node.type.name === "image") parts.push(`[${node.attrs.src}]`);
  });
  return parts.join("");
};

afterEach(() => vi.unstubAllGlobals());

describe("insertFiles", () => {
  it("keeps the order of dropped images", async () => {
    const view = editorWith("onetwo");
    await insertFiles(view, [upload("a"), upload("b")], 4);
    expect(textOf(view)).toBe("one[/files/a][/files/b]two");
  });

  it("keeps the place of a drop while the person types before it", async () => {
    const view = editorWith("onetwo", (current) =>
      current.dispatch(current.state.tr.insertText("zero ", 1)),
    );
    await insertFiles(view, [upload("a")], 4);
    expect(textOf(view)).toBe("zero one[/files/a]two");
  });

  it("keeps text that the person selects during the upload", async () => {
    const view = editorWith("onetwo", ({ state, dispatch }) =>
      dispatch(state.tr.setSelection(TextSelection.create(state.doc, 1, 4))),
    );
    await insertFiles(view, [upload("a")]);
    expect(textOf(view)).toBe("one[/files/a]two");
  });

  it("puts an image into a code block without losing the code", async () => {
    const view = editorWith("onetwo");
    const code = schema.node("codeBlock", null, [schema.text("const x = 1;")]);
    view.dispatch(
      view.state.tr.replaceWith(0, view.state.doc.content.size, code),
    );
    await insertFiles(view, [upload("a")], 6);
    view.state.doc.check();
    expect(textOf(view)).toBe("const[/files/a] x = 1;");
  });
});

describe("a file that is not an image", () => {
  const markdown = new MarkdownManager({ extensions: contentExtensions });
  const attach = (name: string) => () =>
    Promise.resolve({ url: "/files/1/x.pdf", name });

  it("becomes a link that survives saving and opening the text", async () => {
    for (const name of [
      "plan.pdf",
      "a_b_c [final] (1) *v2*.pdf",
      "notes.md",
      "hind `5` <b>.csv",
    ]) {
      const view = editorWith("see ");
      await insertFiles(view, [attach(name), attach("b.zip")], 5);
      const saved = markdown
        .serialize(view.state.doc.toJSON() as JSONContent)
        .trim();
      const links: unknown[] = [];
      schema.nodeFromJSON(markdown.parse(saved)).descendants((node) => {
        const link = node.marks.find((mark) => mark.type.name === "link");
        if (link) links.push([node.text, link.attrs.href]);
      });
      expect(links).toEqual([
        [name, "/files/1/x.pdf"],
        ["b.zip", "/files/1/x.pdf"],
      ]);
    }
  });

  it("keeps the code when it goes into a code block", async () => {
    const view = editorWith("onetwo");
    const code = schema.node("codeBlock", null, [schema.text("const x = 1;")]);
    view.dispatch(
      view.state.tr.replaceWith(0, view.state.doc.content.size, code),
    );
    await insertFiles(view, [attach("plan.pdf")], 6);
    view.state.doc.check();
    expect(textOf(view)).toBe("constplan.pdf  x = 1;");
  });
});

describe("pastedFiles", () => {
  const paste = (html: string) =>
    pastedFiles({
      files: [png("a")],
      getData: (type: string) => (type === "text/html" ? html : ""),
    } as unknown as DataTransfer);

  it("takes a screenshot and an image copied from a page", () => {
    expect(paste("")).toHaveLength(1);
    expect(
      paste(
        '<html><head><title>x</title></head><img src="https://a.ee/b.png">',
      ),
    ).toHaveLength(1);
  });

  it("leaves copied text with its picture to the editor", () => {
    expect(paste("<table><tr><td>Rehv</td><td>4</td></tr></table>")).toEqual(
      [],
    );
  });
});
