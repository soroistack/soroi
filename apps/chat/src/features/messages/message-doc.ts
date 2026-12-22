import type { MarkKind, MessageInline } from "~/features/messages/message-text";
import {
  canOpen,
  DELIMITERS,
  isLinkHref,
  parseMessage,
} from "~/features/messages/message-text";

// The composer edits a ProseMirror document. A message is stored as text, so both ways live here.

export type DocMark = { type: string; attrs?: Record<string, unknown> };

export type DocNode = {
  type: string;
  text?: string;
  marks?: DocMark[];
  attrs?: Record<string, unknown>;
  content?: DocNode[];
};

const KINDS = Object.keys(DELIMITERS) as MarkKind[];
// The editor schema keeps marks in this order.
const MARK_ORDER = ["link", "bold", "code", "italic", "strike"];

function inlineNodes(parts: MessageInline[], marks: DocMark[] = []): DocNode[] {
  const nodes: DocNode[] = [];
  const push = (text: string, own: DocMark[]) => {
    const last = nodes.at(-1);
    if (last && JSON.stringify(last.marks ?? []) === JSON.stringify(own))
      last.text += text;
    else
      nodes.push({ type: "text", text, ...(own.length ? { marks: own } : {}) });
  };
  const withMark = (mark: DocMark) =>
    [...marks, mark].sort(
      (a, b) => MARK_ORDER.indexOf(a.type) - MARK_ORDER.indexOf(b.type),
    );
  const pushAll = (children: DocNode[]) => {
    for (const child of children) push(child.text!, child.marks ?? []);
  };
  for (const part of parts) {
    if (part.kind === "text") push(part.text, marks);
    else if (part.kind === "mention") push(`<@${part.userId}>`, marks);
    else if (part.kind === "emoji") push(`:${part.name}:`, marks);
    else if (part.kind === "code") push(part.text, withMark({ type: "code" }));
    else if (part.kind === "link") {
      const [only] = part.children;
      // A bare link stays plain text, so people can edit the address in place.
      if (only?.kind === "text" && only.text === part.href)
        push(part.href, marks);
      else
        pushAll(
          inlineNodes(
            part.children,
            withMark({ type: "link", attrs: { href: part.href } }),
          ),
        );
    } else pushAll(inlineNodes(part.children, withMark({ type: part.kind })));
  }
  return nodes;
}

const paragraph = (parts: MessageInline[]): DocNode => {
  const content = inlineNodes(parts);
  return { type: "paragraph", ...(content.length ? { content } : {}) };
};

export function bodyToDoc(body: string): DocNode {
  return {
    type: "doc",
    content: parseMessage(body).map((block): DocNode => {
      if (block.kind === "line") return paragraph(block.children);
      if (block.kind === "quote")
        return { type: "blockquote", content: block.lines.map(paragraph) };
      if (block.kind === "block")
        return {
          type: "codeBlock",
          attrs: { language: block.language },
          ...(block.text
            ? { content: [{ type: "text", text: block.text }] }
            : {}),
        };
      const content = block.items.map((item) => ({
        type: "listItem",
        content: [paragraph(item)],
      }));
      return block.start === null
        ? { type: "bulletList", content }
        : { type: "orderedList", attrs: { start: block.start }, content };
    }),
  };
}

/** The address of a typed link: "soroi.dev" gets https://. Null when it is not a web or mail address. */
export function linkHref(typed: string) {
  const text = typed.trim();
  const full = /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(text)
    ? text
    : /^[^\s@/]+@[^\s@/]+$/.test(text)
      ? `mailto:${text}`
      : `https://${text}`;
  return URL.canParse(full) ? safeHref(new URL(full).href) : null;
}

// One character of text, or a whole `code` or [text](link).
type Atom = { text: string; marks: Set<MarkKind>; href: string | null };

function lineAtoms(node: DocNode) {
  const lines: Atom[][] = [[]];
  for (const child of node.content ?? []) {
    // Pasted text can hold line breaks inside a paragraph.
    const text = child.type === "hardBreak" ? "\n" : (child.text ?? "");
    const types = new Set((child.marks ?? []).map((mark) => mark.type));
    const href = child.marks?.find((mark) => mark.type === "link")?.attrs?.href;
    const isCode = types.has("code") && !/[`\n]/.test(text);
    for (const piece of isCode ? [`\`${text}\``] : text) {
      if (piece === "\n") lines.push([]);
      else
        lines.at(-1)!.push({
          text: piece,
          marks: new Set(KINDS.filter((kind) => types.has(kind))),
          href: typeof href === "string" ? safeHref(href) : null,
        });
    }
  }
  return lines;
}

// Brackets would end the link early, so they go in encoded.
function safeHref(href: string) {
  if (isLinkHref(href)) return href;
  const encoded = href
    .replace(/\s/g, "%20")
    .replace(/[()<>]/g, (char) => `%${char.charCodeAt(0).toString(16)}`);
  return isLinkHref(encoded) ? encoded : null;
}

const isSpace = (atom: Atom) => !atom.text.trim();

/** Calls back with the start and end of every run of atoms that pass, without the spaces around it. */
function eachRun(
  atoms: Atom[],
  same: (a: Atom, b: Atom) => boolean,
  passes: (atom: Atom) => boolean,
  use: (from: number, to: number, start: number, end: number) => void,
) {
  for (let start = 0; start < atoms.length;) {
    if (!passes(atoms[start]!)) {
      start++;
      continue;
    }
    let end = start + 1;
    while (
      end < atoms.length &&
      passes(atoms[end]!) &&
      same(atoms[start]!, atoms[end]!)
    )
      end++;
    let from = start;
    let to = end;
    while (from < to && isSpace(atoms[from]!)) from++;
    while (to > from && isSpace(atoms[to - 1]!)) to--;
    use(from, to, start, end);
    start = end;
  }
}

function foldLinks(atoms: Atom[]) {
  const folded: Atom[] = [];
  let last = 0;
  eachRun(
    atoms,
    (a, b) => a.href === b.href,
    (atom) => atom.href !== null,
    (from, to) => {
      const label = atoms.slice(from, to);
      const href = label[0]?.href;
      if (!href || label.map((atom) => atom.text).join("") === href) return;
      // Marks over the whole label go around the link, the rest inside it.
      const shared = KINDS.filter((kind) =>
        label.every((atom) => atom.marks.has(kind) || isSpace(atom)),
      );
      const inner = writeAtoms(
        label.map((atom) => ({
          text: atom.text.replace("[", "(").replace("]", ")"),
          marks: new Set(
            [...atom.marks].filter((kind) => !shared.includes(kind)),
          ),
          href: null,
        })),
      );
      folded.push(...atoms.slice(last, from), {
        text: `[${inner}](${href})`,
        marks: new Set(shared),
        href: null,
      });
      last = to;
    },
  );
  return [...folded, ...atoms.slice(last)];
}

function writeAtoms(atoms: Atom[]) {
  const ends = new Map<MarkKind, number[]>();
  for (const kind of KINDS) {
    const delimiter = DELIMITERS[kind][0]!;
    const endOf: number[] = [];
    ends.set(kind, endOf);
    eachRun(
      atoms,
      () => true,
      (atom) => atom.marks.has(kind),
      (from, to, start, end) => {
        for (let i = start; i < end; i++) atoms[i]!.marks.delete(kind);
        if (from === to) return;
        const first = atoms[from]!.text[0]!;
        const last = atoms[to - 1]!.text.at(-1)!;
        const before = atoms[from - 1]?.text.at(-1) ?? "";
        const after = atoms[to]?.text[0] ?? "";
        // Italic inside a word and a mark beside its own sign have no markup, so the text stays plain.
        if (
          !canOpen(kind, before, first) ||
          !canOpen(kind, after, last) ||
          [first, last, before, after].includes(delimiter)
        )
          return;
        for (let i = from; i < to; i++) {
          atoms[i]!.marks.add(kind);
          endOf[i] = to;
        }
      },
    );
  }
  let out = "";
  const open: MarkKind[] = [];
  const close = (wanted: Set<MarkKind>) => {
    while (open.some((kind) => !wanted.has(kind)))
      out += DELIMITERS[open.pop()!];
  };
  atoms.forEach((atom, index) => {
    close(atom.marks);
    // The mark that ends last goes outside.
    const fresh = [...atom.marks]
      .filter((kind) => !open.includes(kind))
      .sort((a, b) => ends.get(b)![index]! - ends.get(a)![index]!);
    for (const kind of fresh) {
      out += DELIMITERS[kind];
      open.push(kind);
    }
    out += atom.text;
  });
  close(new Set());
  return out;
}

const lineTexts = (node: DocNode) =>
  lineAtoms(node).map((atoms) => writeAtoms(foldLinks(atoms)));

function blockText(node: DocNode): string {
  const children = node.content ?? [];
  if (node.type === "codeBlock") {
    const text = children.map((child) => child.text ?? "").join("");
    const longest = Math.max(
      2,
      ...(text.match(/`+/g) ?? []).map((run) => run.length),
    );
    const fence = "`".repeat(longest + 1);
    return `${fence}${node.attrs?.language ?? ""}\n${text}\n${fence}`;
  }
  if (node.type === "blockquote")
    return children
      .flatMap(lineTexts)
      .map((line) => (line ? `> ${line}` : ">"))
      .join("\n");
  if (node.type === "bulletList" || node.type === "orderedList") {
    const start = Number(node.attrs?.start ?? 1);
    return children
      .map((item, index) => {
        const text = (item.content ?? []).flatMap(lineTexts).join("\n");
        return `${node.type === "bulletList" ? "-" : `${start + index}.`} ${text}`;
      })
      .join("\n");
  }
  return lineTexts(node).join("\n");
}

const hasText = (node: DocNode): boolean =>
  Boolean(node.text?.trim()) || (node.content ?? []).some(hasText);

/** The message text of an editor document. Empty when it holds no text, only an empty list or quote. */
export function docToBody(doc: DocNode) {
  return hasText(doc)
    ? (doc.content ?? []).map(blockText).join("\n").trim()
    : "";
}
