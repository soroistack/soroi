import type { DocNode } from "~/features/doc/doc";

const MARKER = /^\s*(?:[-*+]\s+)?\[([ xX]?)\]\s+/;

export function readMarker(line: string) {
  const match = MARKER.exec(line);
  return match
    ? { checked: /x/i.test(match[1] ?? ""), length: match[0].length }
    : null;
}

export function withoutMarkers(text: string) {
  return text
    .split("\n")
    .map((line) => line.slice(readMarker(line)?.length ?? 0))
    .join("\n");
}

function toCheck(paragraph: DocNode | undefined): DocNode | null {
  const [first, ...rest] = paragraph?.content ?? [];
  const marker = first?.type === "text" ? readMarker(first.text ?? "") : null;
  if (!first || !marker) return null;
  const text = first.text!.slice(marker.length);
  const content = text ? [{ ...first, text }, ...rest] : rest;
  if (content.length === 0) return null;
  return {
    type: "taskItem",
    attrs: { checked: marker.checked },
    content: [{ type: "paragraph", content }],
  };
}

function checkedItem(item: DocNode): DocNode | null {
  const [first, ...rest] = item.content ?? [];
  const check = first?.type === "paragraph" ? toCheck(first) : null;
  if (!check) return null;
  return { ...check, content: [...check.content!, ...rest] };
}

export function markersToChecks(doc: DocNode): DocNode {
  const out: DocNode[] = [];
  let found = false;
  const add = (type: string, item: DocNode) => {
    const last = out.at(-1);
    if (last?.type === type) last.content!.push(item);
    else out.push({ type, content: [item] });
  };
  for (const block of doc.content ?? []) {
    if (block.type === "paragraph") {
      const check = toCheck(block);
      if (check) add("taskList", check);
      else out.push(block);
      found ||= check !== null;
    } else if (block.type === "bulletList" || block.type === "taskList") {
      for (const item of block.content ?? []) {
        const check = checkedItem(item);
        if (check) add("taskList", check);
        else add(block.type, item);
        found ||= check !== null;
      }
    } else {
      out.push(block);
    }
  }
  return found ? { ...doc, content: out } : doc;
}
