import type { EditorView } from "@tiptap/pm/view";
import { TextSelection } from "@tiptap/pm/state";
import { toast } from "sonner";
import { isImage } from "~/features/files/upload-image";

const NOT_TEXT =
  /<(head|style)\b[\s\S]*?<\/\1>|<!--[\s\S]*?-->|<[^>]*>|&nbsp;/gi;

// Excel and Word put a picture of the copied text next to the text. Then the text is what the person wants.
export function pastedImages(data: DataTransfer | null) {
  const html = data?.getData("text/html") ?? "";
  if (html.replace(NOT_TEXT, "").trim()) return [];
  return Array.from(data?.files ?? []).filter(isImage);
}

// Stores the images one by one, so they keep their order in the text. Each function saves one image
// and gives its URL. They go to the cursor, and a drop moves the cursor first: the editor keeps it in
// place while the person types during the upload.
export async function insertImages(
  view: EditorView,
  images: (() => Promise<string>)[],
  at?: number,
) {
  if (at !== undefined) {
    const { tr, doc } = view.state;
    view.dispatch(tr.setSelection(TextSelection.near(doc.resolve(at))));
  }
  for (const save of images) {
    try {
      const src = await save();
      // The person can leave the page before the upload ends.
      if (view.isDestroyed) return;
      const { tr, schema, selection } = view.state;
      // Next to a selection, not over it: the person can select text during the upload.
      view.dispatch(tr.insert(selection.to, schema.node("image", { src })));
    } catch (error) {
      toast.error((error as Error).message);
    }
  }
}
