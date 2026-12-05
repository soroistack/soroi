import type { DocNode } from "~/features/doc/doc";

// Expo Go has no native rich editor. There a page is edited as plain text and photos, but only
// when it holds nothing but plain paragraphs and images, so no formatting is lost.

export type PlainPart =
  | { kind: "text"; text: string }
  | { kind: "image"; key: string; attrs: Record<string, unknown> };

let keys = 0;
const imagePart = (attrs: Record<string, unknown>): PlainPart => ({
  kind: "image",
  key: `img-${++keys}`,
  attrs,
});

/** Text, then image and text in turns, so there is always a text field after a photo. */
function alternate(parts: PlainPart[]) {
  const out: PlainPart[] = [];
  for (const part of parts) {
    const last = out.at(-1);
    if (part.kind === "text" && last?.kind === "text") {
      // Two text parts meet when a photo between them goes. An empty one adds no line.
      const text = [last.text, part.text].filter(Boolean).join("\n");
      out[out.length - 1] = { kind: "text", text };
    } else {
      if (part.kind === "image" && last?.kind !== "text")
        out.push({ kind: "text", text: "" });
      out.push(part);
    }
  }
  if (out.at(-1)?.kind !== "text") out.push({ kind: "text", text: "" });
  return out;
}

/** The page as text and photos, one line per paragraph, or null when it has any formatting. */
export function plainParts(doc: DocNode): PlainPart[] | null {
  const parts: PlainPart[] = [];
  let lines: string[] | null = null;
  const endText = () => {
    if (lines) parts.push({ kind: "text", text: lines.join("\n") });
    lines = null;
  };
  for (const block of doc.content ?? []) {
    if (block.type === "image") {
      endText();
      parts.push(imagePart({ ...block.attrs }));
      continue;
    }
    if (block.type !== "paragraph") return null;
    let line = "";
    for (const node of block.content ?? []) {
      if (node.type !== "text" || node.marks?.length) return null;
      line += node.text ?? "";
    }
    (lines ??= []).push(line);
  }
  endText();
  return alternate(parts);
}

/** Adds a photo after the text part at `index`, with an empty text part after it. */
export function addImage(parts: PlainPart[], index: number, src: string) {
  return alternate([
    ...parts.slice(0, index + 1),
    imagePart({ src }),
    ...parts.slice(index + 1),
  ]);
}

export function removeImage(parts: PlainPart[], key: string) {
  return alternate(parts.filter((p) => p.kind !== "image" || p.key !== key));
}

export function partsDoc(parts: PlainPart[]): DocNode {
  const content: DocNode[] = [];
  for (const part of parts) {
    if (part.kind === "image") {
      content.push({ type: "image", attrs: part.attrs });
      continue;
    }
    if (!part.text) continue;
    for (const line of part.text.split("\n"))
      content.push(
        line
          ? { type: "paragraph", content: [{ type: "text", text: line }] }
          : { type: "paragraph" },
      );
  }
  return { type: "doc", content };
}
