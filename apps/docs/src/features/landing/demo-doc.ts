import type { DocMark, DocNode } from "~/features/documents/doc";

// Short builders for the demo documents. They make the same JSON as the editor.
export const text = (value: string, marks?: DocMark[]): DocNode => ({
  type: "text",
  text: value,
  ...(marks ? { marks } : {}),
});

export const bold: DocMark = { type: "bold" };

export const size = (points: number): DocMark => ({
  type: "textStyle",
  attrs: { fontSize: `${points}pt` },
});

export const p = (
  value: string | DocNode[] = "",
  textAlign = "left",
): DocNode => ({
  type: "paragraph",
  attrs: { textAlign },
  content: typeof value === "string" ? (value ? [text(value)] : []) : value,
});

export const h = (level: number, value: string | DocNode[]): DocNode => ({
  type: "heading",
  attrs: { level, textAlign: "left" },
  content: typeof value === "string" ? (value ? [text(value)] : []) : value,
});

export const bullets = (items: string[]): DocNode => ({
  type: "bulletList",
  content: items.map((item) => ({ type: "listItem", content: [p(item)] })),
});

const cell = (type: string, value: string, textAlign: string): DocNode => ({
  type,
  attrs: { colspan: 1, rowspan: 1, colwidth: null },
  content: [p(value, textAlign)],
});

/** A table with a header row. The last column is aligned right, like a price. */
export const table = (rows: string[][]): DocNode => ({
  type: "table",
  content: rows.map((row, i) => ({
    type: "tableRow",
    content: row.map((value, column) =>
      cell(
        i === 0 ? "tableHeader" : "tableCell",
        value,
        column === row.length - 1 ? "right" : "left",
      ),
    ),
  })),
});

export const doc = (...content: DocNode[]): DocNode => ({
  type: "doc",
  content,
});

/** The same doc in another text size. Headings grow with the text. */
export function sized(node: DocNode, points: number): DocNode {
  if (node.type === "text")
    return { ...node, marks: [...(node.marks ?? []), size(points)] };
  const next =
    node.type === "heading"
      ? Math.round(points * (node.attrs?.level === 1 ? 1.5 : 1.25))
      : points;
  return {
    ...node,
    content: node.content?.map((child) => sized(child, next)),
  };
}
