import type { EditorView } from "@tiptap/pm/view";
import { toast } from "sonner";
import { uploadImage } from "~/features/files/upload-image";

// Uploads the files one by one, so they keep their order in the text. Without a position they go to
// the cursor.
export async function insertImages(
  view: EditorView,
  files: File[],
  at?: number,
) {
  for (const file of files) {
    try {
      const src = await uploadImage(file);
      // The person can leave the page before the upload ends.
      if (view.isDestroyed) return;
      const { tr, schema, doc } = view.state;
      const node = schema.node("image", { src });
      view.dispatch(
        at === undefined
          ? tr.replaceSelectionWith(node)
          : tr.insert(Math.min(at, doc.content.size), node),
      );
    } catch (error) {
      toast.error((error as Error).message);
    }
  }
}
