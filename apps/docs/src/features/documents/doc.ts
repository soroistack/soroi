// The editor's document format (ProseMirror JSON). Shared by the editor, the server, DocView and the .docx export.
export type DocMark = { type: string; attrs?: Record<string, unknown> };

export type DocNode = {
  type: string;
  attrs?: Record<string, unknown>;
  content?: DocNode[];
  marks?: DocMark[];
  text?: string;
};

export const emptyDoc: DocNode = { type: "doc", content: [] };

// Images are stored apart, so 5 MB of JSON is far above a real document.
export const MAX_BODY_BYTES = 5_000_000;

const BLOCKS = new Set([
  "paragraph",
  "heading",
  "listItem",
  "blockquote",
  "codeBlock",
  "tableCell",
  "tableHeader",
]);

function walk(node: DocNode, visit: (node: DocNode) => void) {
  visit(node);
  for (const child of node.content ?? []) walk(child, visit);
}

/** The text of a doc, one line per block. */
export function docText(doc: DocNode) {
  const lines: string[] = [];
  let line = "";
  function add(node: DocNode) {
    if (node.type === "text") line += node.text ?? "";
    if (node.type === "hardBreak") line += "\n";
    for (const child of node.content ?? []) add(child);
    if (BLOCKS.has(node.type) && line.trim()) {
      lines.push(line.trim());
      line = "";
    }
  }
  add(doc);
  if (line.trim()) lines.push(line.trim());
  return lines.join("\n");
}

const FILE_URL = /^\/files\/([0-9a-f-]{36})$/;

/** The id of an uploaded image from its src, or null for an outside image. */
export function fileIdOf(src: unknown) {
  return typeof src === "string" ? (FILE_URL.exec(src)?.[1] ?? null) : null;
}

/** The ids of the uploaded images in a doc. */
export function docFiles(doc: DocNode) {
  const ids = new Set<string>();
  walk(doc, (node) => {
    const id = node.type === "image" ? fileIdOf(node.attrs?.src) : null;
    if (id) ids.add(id);
  });
  return [...ids];
}
