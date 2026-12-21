export type NoteNode =
  | { type: "text"; text: string }
  | { type: "bold"; children: NoteNode[] }
  | { type: "italic"; children: NoteNode[] }
  | { type: "link"; href: string; children: NoteNode[] };

export type NoteLine =
  | { type: "text"; content: NoteNode[] }
  | { type: "heading"; level: number; content: NoteNode[] }
  | { type: "item"; indent: number; marker: string; content: NoteNode[] }
  | { type: "check"; indent: number; done: boolean; content: NoteNode[] };

const HEADING = /^(#{1,6})\s+(\S.*)$/;
const CHECK = /^(\s*[-*]\s+\[)([ xX])(\](?:\s.*)?)$/;
const ITEM = /^(\s*)([-*]|\d{1,3}[.)])\s+(\S.*)$/;

// In order: [text](link), a bare web link, **bold** or __bold__, *italic* or _italic_.
// Only http(s) and mailto links match, so a javascript: link stays plain text.
const INLINE = new RegExp(
  [
    /\[(?<label>[^[\]]+)\]\((?<href>(?:https?:\/\/|mailto:)[^\s()]*(?:\([^\s()]*\)[^\s()]*)*)\)/,
    /(?<url>https?:\/\/(?:\([^\s<>()]*\)|[^\s<>()])*(?:\([^\s<>()]*\)|[^\s<>().,;:!?'"\]*_]))/,
    /(?<![\w*])\*\*(?=\S)(?<bold>.+?)(?<=\S)\*\*(?![\w*])/,
    /(?<![\w_])__(?=\S)(?<bold2>.+?)(?<=\S)__(?![\w_])/,
    /(?<![\w*])\*(?![\s*])(?<italic>(?:[^*]|\*\*)+?)(?<!\s)\*(?![\w*])/,
    /(?<![\w_])_(?![\s_])(?<italic2>(?:[^_]|__)+?)(?<!\s)_(?![\w_])/,
  ]
    .map((part) => part.source)
    .join("|"),
  "gu",
);

function parseInline(text: string): NoteNode[] {
  const nodes: NoteNode[] = [];
  let end = 0;
  for (const match of text.matchAll(INLINE)) {
    const found = match.groups!;
    if (match.index > end)
      nodes.push({ type: "text", text: text.slice(end, match.index) });
    end = match.index + match[0].length;
    const bold = found.bold ?? found.bold2;
    if (found.href)
      nodes.push({
        type: "link",
        href: found.href,
        children: [{ type: "text", text: found.label! }],
      });
    else if (found.url)
      nodes.push({
        type: "link",
        href: found.url,
        children: [{ type: "text", text: found.url }],
      });
    else if (bold) nodes.push({ type: "bold", children: parseInline(bold) });
    else
      nodes.push({
        type: "italic",
        children: parseInline((found.italic ?? found.italic2)!),
      });
  }
  if (end < text.length) nodes.push({ type: "text", text: text.slice(end) });
  return nodes;
}

const indentOf = (space: string) =>
  Math.min(4, Math.floor(space.replaceAll("\t", "  ").length / 2));

function parseLine(line: string): NoteLine {
  const heading = HEADING.exec(line);
  if (heading)
    return {
      type: "heading",
      level: heading[1]!.length,
      content: parseInline(heading[2]!),
    };
  const check = CHECK.exec(line);
  if (check)
    return {
      type: "check",
      indent: indentOf(/^\s*/.exec(line)![0]),
      done: check[2] !== " ",
      content: parseInline(check[3]!.slice(1).trim()),
    };
  const item = ITEM.exec(line);
  if (item)
    return {
      type: "item",
      indent: indentOf(item[1]!),
      marker: /\d/.test(item[2]!) ? item[2]! : "•",
      content: parseInline(item[3]!),
    };
  return { type: "text", content: parseInline(line) };
}

// One entry per line of the notes, empty lines too, so plain text keeps its look and a checkbox knows its line.
export function parseNotes(notes: string): NoteLine[] {
  return notes.split(/\r?\n/).map(parseLine);
}

export function hasFormatting(notes: string) {
  return parseNotes(notes).some(
    (line) =>
      line.type !== "text" || line.content.some((node) => node.type !== "text"),
  );
}

// The text of a checkbox line without its tick, or null for any other line.
export function checkText(notes: string, line: number) {
  const check = CHECK.exec(notes.split(/\r?\n/)[line] ?? "");
  return check ? check[3]!.slice(1).trim() : null;
}

export function setCheck(notes: string, line: number, done: boolean) {
  return notes
    .split("\n")
    .map((text, index) =>
      index === line
        ? text.replace(/^(\s*[-*]\s+\[)[ xX]\]/, `$1${done ? "x" : " "}]`)
        : text,
    )
    .join("\n");
}
