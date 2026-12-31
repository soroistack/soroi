import type { DocNode } from "~/features/doc/doc";
import { readMarker } from "~/features/doc/checks";
import { cursorAfter } from "~/features/doc/history";

// Expo Go has no native rich editor. There a page is edited as plain text, checkboxes and photos, but only
// when it holds nothing but plain paragraphs, plain checkboxes and images, so no formatting is lost.

type TextPart = { kind: "text"; key: string; text: string };
type CheckPart = { kind: "check"; key: string; text: string; checked: boolean };
type ImagePart = {
  kind: "image";
  key: string;
  attrs: Record<string, unknown>;
};
export type PlainPart = TextPart | CheckPart | ImagePart;
export type Cursor = { key: string; at: number };
export type Edited = { parts: PlainPart[]; cursor: Cursor | null };

let keys = 0;
const newKey = () => `part-${++keys}`;
const textPart = (text: string): TextPart => ({
  kind: "text",
  key: newKey(),
  text,
});
const checkPart = (text: string, checked: boolean): CheckPart => ({
  kind: "check",
  key: newKey(),
  text,
  checked,
});
const imagePart = (attrs: Record<string, unknown>): ImagePart => ({
  kind: "image",
  key: newKey(),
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
      out[out.length - 1] = { ...last, text };
    } else {
      if (part.kind === "image" && last?.kind !== "text")
        out.push(textPart(""));
      out.push(part);
    }
  }
  if (out.at(-1)?.kind !== "text") out.push(textPart(""));
  return out;
}

function plainText(block: DocNode | undefined) {
  if (block?.type !== "paragraph") return null;
  let text = "";
  for (const node of block.content ?? []) {
    if (node.type !== "text" || node.marks?.length) return null;
    text += node.text ?? "";
  }
  return text;
}

/** The page as text, checkboxes and photos, one line per paragraph, or null when it has any formatting. */
export function plainParts(doc: DocNode): PlainPart[] | null {
  const parts: PlainPart[] = [];
  let lines: string[] | null = null;
  const endText = () => {
    if (lines) parts.push(textPart(lines.join("\n")));
    lines = null;
  };
  for (const block of doc.content ?? []) {
    if (block.type === "image") {
      endText();
      parts.push(imagePart({ ...block.attrs }));
      continue;
    }
    if (block.type === "taskList") {
      endText();
      for (const item of block.content ?? []) {
        const text = plainText(item.content?.[0]);
        if (text === null || item.content!.length > 1) return null;
        parts.push(checkPart(text, item.attrs?.checked === true));
      }
      continue;
    }
    const line = plainText(block);
    if (line === null) return null;
    (lines ??= []).push(line);
  }
  endText();
  return alternate(parts);
}

export function editText(
  parts: PlainPart[],
  key: string,
  text: string,
): Edited {
  const index = parts.findIndex((p) => p.key === key);
  const part = parts[index];
  if (!part || part.kind === "image") return { parts, cursor: null };
  const lines = text.split("\n");
  const markers = lines.map(readMarker);
  const split = part.kind === "check" && lines.length > 1;
  if (!split && !markers.some(Boolean))
    return {
      parts: parts.map((p) => (p === part ? { ...part, text } : p)),
      cursor: null,
    };
  if (split && !text.trim()) return checkToText(parts, key);

  const made: (TextPart | CheckPart)[] = [];
  let left = cursorAfter(part.text, text);
  let cursor: Cursor | null = null;
  for (const [i, line] of lines.entries()) {
    const marker = markers[i];
    const body = line.slice(marker?.length ?? 0);
    const last = made.at(-1);
    let before = 0;
    if (marker || part.kind === "check") {
      const checked =
        marker?.checked ??
        (i === 0 && part.kind === "check" ? part.checked : false);
      made.push(checkPart(body, checked));
    } else if (last?.kind === "text") {
      before = last.text.length + 1;
      last.text += `\n${body}`;
    } else {
      made.push(textPart(body));
    }
    if (!cursor && left <= line.length)
      cursor = {
        key: made.at(-1)!.key,
        at: before + Math.max(0, left - (marker?.length ?? 0)),
      };
    left -= line.length + 1;
  }
  const first = made[0]!;
  if (first.kind === part.kind) {
    if (cursor?.key === first.key) cursor = { ...cursor, key: part.key };
    first.key = part.key;
  }
  return {
    parts: alternate([
      ...parts.slice(0, index),
      ...made,
      ...parts.slice(index + 1),
    ]),
    cursor,
  };
}

export function checkToText(parts: PlainPart[], key: string): Edited {
  const index = parts.findIndex((p) => p.key === key);
  const part = parts[index];
  if (part?.kind !== "check") return { parts, cursor: null };
  const above = parts[index - 1];
  const below = parts[index + 1];
  const joined: TextPart = {
    kind: "text",
    key: above?.kind === "text" ? above.key : newKey(),
    text: [
      ...(above?.kind === "text" && above.text ? [above.text] : []),
      part.text,
      ...(below?.kind === "text" && below.text ? [below.text] : []),
    ].join("\n"),
  };
  return {
    parts: alternate([
      ...parts.slice(0, above?.kind === "text" ? index - 1 : index),
      joined,
      ...parts.slice(below?.kind === "text" ? index + 2 : index + 1),
    ]),
    cursor: {
      key: joined.key,
      at: above?.kind === "text" && above.text ? above.text.length + 1 : 0,
    },
  };
}

export function joinCheckAbove(parts: PlainPart[], key: string): Edited {
  const index = parts.findIndex((p) => p.key === key);
  const part = parts[index];
  const above = parts[index - 1];
  if (part?.kind !== "text" || above?.kind !== "check")
    return { parts, cursor: null };
  const [line, ...rest] = part.text.split("\n");
  return {
    parts: alternate([
      ...parts.slice(0, index - 1),
      { ...above, text: above.text + line },
      ...(rest.length > 0 ? [{ ...part, text: rest.join("\n") }] : []),
      ...parts.slice(index + 1),
    ]),
    cursor: { key: above.key, at: above.text.length },
  };
}

export function toggleCheck(parts: PlainPart[], { key, at }: Cursor): Edited {
  const part = parts.find((p) => p.key === key);
  if (part?.kind !== "text") return checkToText(parts, key);
  const start = part.text.slice(0, at).lastIndexOf("\n") + 1;
  const { parts: next, cursor } = editText(
    parts,
    key,
    `${part.text.slice(0, start)}[ ] ${part.text.slice(start)}`,
  );
  return { parts: next, cursor: cursor && { key: cursor.key, at: at - start } };
}

export function tick(parts: PlainPart[], key: string): PlainPart[] {
  return parts.map((p) =>
    p.kind === "check" && p.key === key ? { ...p, checked: !p.checked } : p,
  );
}

export function cursorBetween(
  from: PlainPart[],
  to: PlainPart[],
): Cursor | null {
  for (const part of to) {
    if (part.kind === "image") continue;
    const old = from.find((p) => p.key === part.key);
    if (old?.kind !== part.kind) return { key: part.key, at: part.text.length };
    if (old.text !== part.text)
      return { key: part.key, at: cursorAfter(old.text, part.text) };
  }
  const gone = from.findIndex((p) => !to.some((t) => t.key === p.key));
  const above = to[gone - 1];
  return above && above.kind !== "image"
    ? { key: above.key, at: above.text.length }
    : null;
}

/** Adds a photo after the part with the cursor, with an empty text part after it. */
export function addImage(
  parts: PlainPart[],
  key: string | null,
  src: string,
): Edited {
  const found = parts.findIndex((p) => p.key === key);
  const index = found < 0 ? parts.length - 1 : found;
  const image = imagePart({ src });
  const next = alternate([
    ...parts.slice(0, index + 1),
    image,
    ...parts.slice(index + 1),
  ]);
  return {
    parts: next,
    cursor: { key: next[next.indexOf(image) + 1]!.key, at: 0 },
  };
}

export function removeImage(parts: PlainPart[], key: string) {
  return alternate(parts.filter((p) => p.kind !== "image" || p.key !== key));
}

export function partsDoc(parts: PlainPart[]): DocNode {
  const content: DocNode[] = [];
  const paragraph = (text: string): DocNode =>
    text
      ? { type: "paragraph", content: [{ type: "text", text }] }
      : { type: "paragraph" };
  for (const part of parts) {
    if (part.kind === "image") {
      content.push({ type: "image", attrs: part.attrs });
    } else if (part.kind === "check") {
      const item = {
        type: "taskItem",
        attrs: { checked: part.checked },
        content: [paragraph(part.text)],
      };
      const last = content.at(-1);
      if (last?.type === "taskList") last.content!.push(item);
      else content.push({ type: "taskList", content: [item] });
    } else if (part.text) {
      content.push(...part.text.split("\n").map(paragraph));
    }
  }
  return { type: "doc", content };
}
