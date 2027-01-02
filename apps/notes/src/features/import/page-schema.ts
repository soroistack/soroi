import type { DocNode } from "~/features/pages/doc";
import { Image } from "@tiptap/extension-image";
import { getSchema, Node } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";

// The nodes of the page editor (use-page-editor.ts), without its menus.
const schema = getSchema([
  StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
  Image,
  Node.create({
    name: "pageLink",
    group: "inline",
    inline: true,
    atom: true,
    addAttributes: () => ({ id: { default: null } }),
  }),
]);

/** The editor shows a doc it cannot read as an empty page and then saves over it, so an import checks first. */
export function opensInEditor(doc: DocNode) {
  try {
    const root = schema.nodeFromJSON(doc);
    let valid = root.type.validContent(root.content);
    root.descendants((node) => {
      valid &&= node.type.validContent(node.content);
      return valid;
    });
    return valid;
  } catch {
    return false;
  }
}
