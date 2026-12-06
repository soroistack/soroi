import type { DocNode } from "~/features/documents/doc";
import { getSchema } from "@tiptap/core";
import { Node } from "@tiptap/pm/model";
import { documentExtensions } from "~/features/documents/editor-extensions";

const schema = getSchema(documentExtensions());

/** The body as editor content. A new document is stored without blocks, which the schema refuses. */
export function editorContent(body: DocNode): DocNode {
  return body.content?.length
    ? body
    : { ...body, content: [{ type: "paragraph" }] };
}

/** Null when the editor can open the body, else the reason it cannot. */
export function bodyProblem(body: DocNode) {
  // The editor opens an empty doc through editorContent.
  if (body.type === "doc" && !body.content?.length) return null;
  try {
    Node.fromJSON(schema, body).check();
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}
