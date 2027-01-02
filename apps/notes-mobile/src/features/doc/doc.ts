// The web editor's document format (ProseMirror JSON from TipTap StarterKit, Image and pageLink).
// The server stores it as is. The phone keeps the same format, so sync never converts.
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

/** The text of a doc, one line per block. Page links show the title from `title`. */
export function docText(
  doc: DocNode,
  title: (id: string) => string = () => "",
) {
  const lines: string[] = [];
  let line = "";
  function add(node: DocNode) {
    if (node.type === "text") line += node.text ?? "";
    if (node.type === "hardBreak") line += " ";
    if (node.type === "pageLink") line += title(String(node.attrs?.id ?? ""));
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

/** The image sources in a doc, without repeats. */
export function docImages(doc: DocNode) {
  const srcs = new Set<string>();
  walk(doc, (node) => {
    const src = node.attrs?.src;
    if (node.type === "image" && typeof src === "string") srcs.add(src);
  });
  return [...srcs];
}

type Swap = (value: string) => string | undefined;

/** A copy of the doc with page link ids and image sources swapped. Undefined keeps the value. */
export function mapRefs(doc: DocNode, link: Swap, src: Swap): DocNode {
  const key =
    doc.type === "pageLink" ? "id" : doc.type === "image" ? "src" : null;
  const swap = doc.type === "pageLink" ? link : src;
  const value = key ? doc.attrs?.[key] : undefined;
  const next = typeof value === "string" ? swap(value) : undefined;
  return {
    ...doc,
    ...(key && next !== undefined
      ? { attrs: { ...doc.attrs, [key]: next } }
      : {}),
    ...(doc.content
      ? { content: doc.content.map((c) => mapRefs(c, link, src)) }
      : {}),
  };
}

function sameMarks(a: DocMark[] | undefined, b: DocMark[] | undefined) {
  return JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
}

/**
 * The doc without editor defaults: null attrs, link attrs other than href, mark order,
 * split text nodes and the lone empty paragraph of a new page. Two docs that normalize
 * the same look the same in every editor.
 */
export function normalize(node: DocNode): DocNode {
  const out: DocNode = { type: node.type };
  const kept: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node.attrs ?? {})) {
    if (value === null || value === undefined) continue;
    if (node.type === "link" && key !== "href") continue;
    kept[key] = value;
  }
  if (node.type === "orderedList" && kept.start === undefined) kept.start = 1;
  const keys = Object.keys(kept).sort();
  if (keys.length > 0)
    out.attrs = Object.fromEntries(keys.map((k) => [k, kept[k]]));
  if (node.text !== undefined) out.text = node.text;
  const marks = (node.marks ?? [])
    .map((m) => normalize(m) as DocMark)
    .sort((a, b) => a.type.localeCompare(b.type));
  if (marks.length > 0) out.marks = marks;
  const content: DocNode[] = [];
  for (const child of (node.content ?? []).map(normalize)) {
    if (child.type === "text" && !child.text) continue;
    const last = content.at(-1);
    if (
      last?.type === "text" &&
      child.type === "text" &&
      sameMarks(last.marks, child.marks)
    ) {
      last.text = (last.text ?? "") + (child.text ?? "");
      continue;
    }
    content.push(child);
  }
  const lone =
    content.length === 1 &&
    content[0]?.type === "paragraph" &&
    !content[0].content;
  if (node.type === "doc" && lone) content.length = 0;
  if (content.length > 0) out.content = content;
  return out;
}

export function sameDoc(a: DocNode, b: DocNode) {
  return JSON.stringify(normalize(a)) === JSON.stringify(normalize(b));
}
