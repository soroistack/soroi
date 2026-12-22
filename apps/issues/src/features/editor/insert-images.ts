import type { EditorView } from "@tiptap/pm/view";
import { toast } from "sonner";

// Stores the images one by one, so they keep their order in the text. Each function saves one image
// and gives its URL. Without a position they go to the cursor.
export async function insertImages(
  view: EditorView,
  images: (() => Promise<string>)[],
  at?: number,
) {
  for (const save of images) {
    try {
      const src = await save();
      // The person can leave the page before the upload ends.
      if (view.isDestroyed) return;
      const { tr, schema, doc } = view.state;
      const node = schema.node("image", { src });
      if (at === undefined) tr.replaceSelectionWith(node);
      else {
        tr.insert(Math.min(at, doc.content.size), node);
        // The next image goes after this one.
        at = tr.mapping.map(at);
      }
      view.dispatch(tr);
    } catch (error) {
      toast.error((error as Error).message);
    }
  }
}
