import type { DocNode } from "~/features/doc/doc";

// Expo Go has no native rich editor. There a page is edited as plain text, but only when it holds
// nothing but plain paragraphs, so no formatting is lost.

/** The page as plain text, one line per paragraph, or null when it has any formatting. */
export function plainText(doc: DocNode): string | null {
  const lines: string[] = [];
  for (const block of doc.content ?? []) {
    if (block.type !== "paragraph") return null;
    let line = "";
    for (const node of block.content ?? []) {
      if (node.type !== "text" || node.marks?.length) return null;
      line += node.text ?? "";
    }
    lines.push(line);
  }
  return lines.join("\n");
}

export function plainDoc(text: string): DocNode {
  if (!text) return { type: "doc", content: [] };
  return {
    type: "doc",
    content: text
      .split("\n")
      .map((line) =>
        line
          ? { type: "paragraph", content: [{ type: "text", text: line }] }
          : { type: "paragraph" },
      ),
  };
}
