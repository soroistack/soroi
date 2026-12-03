import type { DocNode } from "~/features/documents/doc";
import { getSchema } from "@tiptap/core";
import { Node } from "@tiptap/pm/model";
import { documentExtensions } from "~/features/documents/editor-extensions";

const schema = getSchema(documentExtensions());

/** Null when the editor can open the body, else the reason it cannot. */
export function bodyProblem(body: DocNode) {
  // The schema wants at least one block, but the editor fills an empty doc with a paragraph.
  if (body.type === "doc" && !body.content?.length) return null;
  try {
    Node.fromJSON(schema, body).check();
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}
