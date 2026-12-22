import type { DocNode } from "~/features/doc/doc";

/** Adds spoken text as a new paragraph at the end. An empty last paragraph takes the text instead. */
export function appendText(doc: DocNode, text: string): DocNode {
  const words = text.trim();
  if (!words) return doc;
  const blocks = [...(doc.content ?? [])];
  const last = blocks.at(-1);
  if (last?.type === "paragraph" && !last.content?.length) blocks.pop();
  const sentence = words[0]!.toUpperCase() + words.slice(1);
  blocks.push({
    type: "paragraph",
    content: [{ type: "text", text: sentence }],
  });
  return { ...doc, content: blocks };
}
