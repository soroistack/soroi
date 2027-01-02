import type { Schema } from "@tiptap/pm/model";
import type { EditorView } from "@tiptap/pm/view";
import type { StoredFile } from "~/features/files/file-limits";
import { TextSelection } from "@tiptap/pm/state";
import { toast } from "sonner";

const NOT_TEXT =
  /<(head|style)\b[\s\S]*?<\/\1>|<!--[\s\S]*?-->|<[^>]*>|&nbsp;/gi;

// Excel and Word put a picture of the copied text next to the text. Then the text is what the person wants.
export function pastedFiles(data: DataTransfer | null) {
  const html = data?.getData("text/html") ?? "";
  if (html.replace(NOT_TEXT, "").trim()) return [];
  return Array.from(data?.files ?? []);
}

// The space after a link keeps the next typed words out of it.
function nodesFor(schema: Schema, { url, name }: StoredFile) {
  return name === null
    ? [schema.node("image", { src: url })]
    : [
        schema.text(name, [schema.mark("link", { href: url })]),
        schema.text(" "),
      ];
}

// Stores the files one by one, so they keep their order in the text. Each function saves one file.
// They go to the cursor, and a drop moves the cursor first: the editor keeps it in place while the
// person types during the upload.
export async function insertFiles(
  view: EditorView,
  files: (() => Promise<StoredFile>)[],
  at?: number,
) {
  if (at !== undefined) {
    const { tr, doc } = view.state;
    view.dispatch(tr.setSelection(TextSelection.near(doc.resolve(at))));
  }
  for (const save of files) {
    try {
      const stored = await save();
      // The person can leave the page before the upload ends.
      if (view.isDestroyed) return;
      const { tr, schema, selection } = view.state;
      // Next to a selection, not over it: the person can select text during the upload.
      view.dispatch(tr.insert(selection.to, nodesFor(schema, stored)));
    } catch (error) {
      toast.error((error as Error).message);
    }
  }
}
