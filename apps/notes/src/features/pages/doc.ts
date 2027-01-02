// The editor's document format (ProseMirror JSON). Shared by the editor, the server and the read-only view.
export type DocMark = { type: string; attrs?: Record<string, unknown> };

export type DocNode = {
  type: string;
  attrs?: Record<string, unknown>;
  content?: DocNode[];
  marks?: DocMark[];
  text?: string;
};

export const emptyDoc: DocNode = { type: "doc", content: [] };

const BLOCKS = new Set([
  "paragraph",
  "heading",
  "listItem",
  "taskItem",
  "blockquote",
  "codeBlock",
]);

function walk(node: DocNode, visit: (node: DocNode) => void) {
  visit(node);
  for (const child of node.content ?? []) walk(child, visit);
}

/** The text of a doc, one line per block. Page links count as their target id. */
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

/** The ids of the pages a doc links to, without repeats. */
export function docLinks(doc: DocNode) {
  const ids = new Set<string>();
  walk(doc, (node) => {
    const id = node.attrs?.id;
    if (node.type === "pageLink" && typeof id === "string") ids.add(id);
  });
  return [...ids];
}

const FILE_URL = /^\/files\/([0-9a-f-]{36})$/;

/** The ids of the uploaded images in a doc. */
export function docFiles(doc: DocNode) {
  const ids = new Set<string>();
  walk(doc, (node) => {
    const src = node.attrs?.src;
    const match =
      node.type === "image" && typeof src === "string"
        ? FILE_URL.exec(src)
        : null;
    if (match?.[1]) ids.add(match[1]);
  });
  return [...ids];
}
