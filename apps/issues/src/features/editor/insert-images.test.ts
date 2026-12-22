import type { EditorView } from "@tiptap/pm/view";
import { getSchema } from "@tiptap/core";
import { EditorState } from "@tiptap/pm/state";
import { expect, it } from "vitest";
import { contentExtensions } from "~/features/editor/editor-extensions";
import { insertImages } from "~/features/editor/insert-images";
import { pastedImages } from "~/features/files/upload-image";

it("keeps the order of several images at the cursor and at a drop", async () => {
  const schema = getSchema(contentExtensions);
  for (const at of [undefined, 3]) {
    const view = {
      isDestroyed: false,
      state: EditorState.create({
        doc: schema.node("doc", null, [
          schema.node("paragraph", null, [schema.text("text")]),
        ]),
      }),
      dispatch(tr: EditorState["tr"]) {
        this.state = this.state.apply(tr);
      },
    };
    const images = ["/a", "/b", "/c"].map((src) => () => Promise.resolve(src));
    await insertImages(view as unknown as EditorView, images, at);
    const found: unknown[] = [];
    view.state.doc.descendants((node) => {
      if (node.type.name === "image") found.push(node.attrs.src);
    });
    expect(found).toEqual(["/a", "/b", "/c"]);
  }
});

it("pastes copied cells as text and a copied image as an image", () => {
  const paste = (texts: Record<string, string>) =>
    pastedImages({
      files: [new File(["x"], "image.png", { type: "image/png" })],
      getData: (type: string) => texts[type] ?? "",
    } as unknown as DataTransfer).length;
  expect(paste({ "text/html": "<table>", "text/plain": "a\tb" })).toBe(0);
  expect(paste({ "text/html": "<img>" })).toBe(1);
  // A file copied in a file manager comes with its name.
  expect(paste({ "text/plain": "image.png" })).toBe(1);
});
