import type { EditorView } from "@tiptap/pm/view";
import { getSchema } from "@tiptap/core";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import { afterEach, describe, expect, it, vi } from "vitest";
import { contentExtensions } from "~/features/editor/editor-extensions";
import { insertImages, pastedImages } from "~/features/editor/insert-images";
import { uploadImage } from "~/features/files/upload-image";

const schema = getSchema(contentExtensions);
const png = (name: string) => new File(["x"], name, { type: "image/png" });
const upload = (name: string) => () => uploadImage(png(name));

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
    return Promise.resolve(Response.json({ url: `/files/${name}` }));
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

describe("insertImages", () => {
  it("keeps the order of dropped images", async () => {
    const view = editorWith("onetwo");
    await insertImages(view, [upload("a"), upload("b")], 4);
    expect(textOf(view)).toBe("one[/files/a][/files/b]two");
  });

  it("keeps the place of a drop while the person types before it", async () => {
    const view = editorWith("onetwo", (current) =>
      current.dispatch(current.state.tr.insertText("zero ", 1)),
    );
    await insertImages(view, [upload("a")], 4);
    expect(textOf(view)).toBe("zero one[/files/a]two");
  });

  it("keeps text that the person selects during the upload", async () => {
    const view = editorWith("onetwo", ({ state, dispatch }) =>
      dispatch(state.tr.setSelection(TextSelection.create(state.doc, 1, 4))),
    );
    await insertImages(view, [upload("a")]);
    expect(textOf(view)).toBe("one[/files/a]two");
  });

  it("puts an image into a code block without losing the code", async () => {
    const view = editorWith("onetwo");
    const code = schema.node("codeBlock", null, [schema.text("const x = 1;")]);
    view.dispatch(
      view.state.tr.replaceWith(0, view.state.doc.content.size, code),
    );
    await insertImages(view, [upload("a")], 6);
    view.state.doc.check();
    expect(textOf(view)).toBe("const[/files/a] x = 1;");
  });
});

describe("pastedImages", () => {
  const paste = (html: string) =>
    pastedImages({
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
