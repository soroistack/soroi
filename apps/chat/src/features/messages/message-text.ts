// Messages are plain text with a small, strict Markdown: **bold**, _italic_, ~~strike~~, `code`, ``` blocks,
// [text](link), "> " quotes, "- " and "1. " lists. Plus <@user-id> mentions, bare links and workspace :emojis:.
// A single * is never markup, and _ only at word edges, so "5 * 3" and "user_id" stay as typed.

export type MarkKind = "bold" | "italic" | "strike";

export type MessageInline =
  | { kind: "text"; text: string }
  | { kind: "mention"; userId: string }
  | { kind: "emoji"; name: string }
  | { kind: "code"; text: string }
  | { kind: "link"; href: string; children: MessageInline[] }
  | { kind: MarkKind; children: MessageInline[] };

export type MessageBlock =
  | { kind: "line"; children: MessageInline[] }
  | { kind: "quote"; lines: MessageInline[][] }
  | { kind: "list"; start: number | null; items: MessageInline[][] }
  | { kind: "block"; text: string; language: string | null };

export const DELIMITERS: Record<MarkKind, string> = {
  bold: "**",
  italic: "_",
  strike: "~~",
};
const MARK_OF = new Map(
  Object.entries(DELIMITERS).map(([kind, text]) => [text, kind as MarkKind]),
);

// The fence can be longer than three, so a block can hold ``` itself.
const BLOCK = /(`{3,8})(?:([^\n`]*)\n)?([\s\S]*?)\1/g;
const HREF = String.raw`(?:https?:\/\/|mailto:)(?:[^\s()<>]|\([^\s()<>]*\))+`;
const LINK_HREF = new RegExp(`^${HREF}$`);
const TOKENS = [
  "<@([0-9a-f-]{36})>",
  "`([^`\\n]+)`",
  `\\[(?!\\s*\\])([^\\[\\]\\n]+)\\]\\((${HREF})\\)`,
  '(https?:\\/\\/[^\\s<>"]+)',
  ":([a-z0-9][a-z0-9_+-]{1,31}):",
  "(\\*+|_+|~+)",
].join("|");
const WORD = /[\p{L}\p{N}]/u;

const count = (text: string, char: string) => text.split(char).length - 1;

/** Only web and mail addresses can be links. Anything else, like javascript:, stays text. */
export function isLinkHref(href: string) {
  return LINK_HREF.test(href);
}

/**
 * True when a delimiter between these two characters can start a mark. It ends one when the
 * characters are swapped. Digits beside ** keep "x**2" as text.
 */
export function canOpen(mark: MarkKind, before: string, after: string) {
  if (!after || /\s/.test(after)) return false;
  if (!WORD.test(before)) return true;
  if (mark === "italic") return false;
  return !(WORD.test(after) && /\d/.test(before + after));
}

// A link ends before trailing punctuation, so "see https://soroi.dev." links without the dot.
// A ")" stays when it closes a "(" in the link, like in Wikipedia links.
function trimLink(url: string, closers: string) {
  let end = url.length;
  while (end > 0) {
    const char = url[end - 1]!;
    const part = url.slice(0, end);
    if (`.,;:!?'"]${closers}`.includes(char)) end--;
    else if (char === ")" && count(part, ")") > count(part, "(")) end--;
    else break;
  }
  return url.slice(0, end);
}

function pushText(parts: MessageInline[], text: string) {
  if (!text) return;
  const last = parts.at(-1);
  if (last?.kind === "text") last.text += text;
  else parts.push({ kind: "text", text });
}

function append(parts: MessageInline[], more: MessageInline[]) {
  for (const part of more)
    if (part.kind === "text") pushText(parts, part.text);
    else parts.push(part);
}

/** Reads one line. Marks without an end stay as the characters people typed. */
function parseInline(text: string, inLink = false): MessageInline[] {
  const tokens = new RegExp(TOKENS, "g");
  const root: MessageInline[] = [];
  const open: { mark: MarkKind; parts: MessageInline[] }[] = [];
  const parts = () => open.at(-1)?.parts ?? root;
  const dropLast = () => {
    const frame = open.pop()!;
    pushText(parts(), DELIMITERS[frame.mark]);
    append(parts(), frame.parts);
  };
  let last = 0;
  for (let match = tokens.exec(text); match; match = tokens.exec(text)) {
    pushText(parts(), text.slice(last, match.index));
    last = tokens.lastIndex;
    const [whole, userId, code, label, href, url, emoji] = match;
    if (userId) parts().push({ kind: "mention", userId });
    else if (code) parts().push({ kind: "code", text: code });
    else if (label && href && !inLink)
      parts().push({ kind: "link", href, children: parseInline(label, true) });
    else if (url && !inLink) {
      const closers = open.map((frame) => DELIMITERS[frame.mark]).join("");
      const found = trimLink(url, closers);
      parts().push({
        kind: "link",
        href: found,
        children: [{ kind: "text", text: found }],
      });
      last = match.index + found.length;
      tokens.lastIndex = last;
    } else if (emoji) parts().push({ kind: "emoji", name: emoji });
    else {
      const mark = MARK_OF.get(whole);
      const before = text[match.index - 1] ?? "";
      const after = text[last] ?? "";
      const at = open.findIndex((frame) => frame.mark === mark);
      if (mark && at >= 0 && canOpen(mark, after, before)) {
        while (open.length > at + 1) dropLast();
        const { parts: children } = open.pop()!;
        parts().push({ kind: mark, children });
      } else if (mark && at < 0 && canOpen(mark, before, after))
        open.push({ mark, parts: [] });
      else pushText(parts(), whole);
    }
  }
  pushText(parts(), text.slice(last));
  while (open.length) dropLast();
  return root;
}

function parseLines(lines: string[]): MessageBlock[] {
  const blocks: MessageBlock[] = [];
  for (const line of lines) {
    const last = blocks.at(-1);
    const quote = /^>(?: (.*))?$/.exec(line);
    const bullet = /^- (.*)$/.exec(line);
    const numbered = /^(\d{1,3})\. (.*)$/.exec(line);
    if (quote) {
      const children = parseInline(quote[1] ?? "");
      if (last?.kind === "quote") last.lines.push(children);
      else blocks.push({ kind: "quote", lines: [children] });
    } else if (bullet) {
      const children = parseInline(bullet[1]!);
      if (last?.kind === "list" && last.start === null)
        last.items.push(children);
      else blocks.push({ kind: "list", start: null, items: [children] });
    } else if (numbered) {
      const children = parseInline(numbered[2]!);
      const number = Number(numbered[1]);
      // A number out of order starts a new list, so people always see the number they typed.
      if (
        last?.kind === "list" &&
        last.start !== null &&
        last.start + last.items.length === number
      )
        last.items.push(children);
      else blocks.push({ kind: "list", start: number, items: [children] });
    } else blocks.push({ kind: "line", children: parseInline(line) });
  }
  return blocks;
}

export function parseMessage(body: string): MessageBlock[] {
  const blocks: MessageBlock[] = [];
  let last = 0;
  // The line break beside a block belongs to the block.
  const pushLines = (from: number, to: number) => {
    const lines = body.slice(from, to).split("\n");
    if (from > 0 && lines[0] === "") lines.shift();
    if (to < body.length && lines.at(-1) === "") lines.pop();
    blocks.push(...parseLines(lines));
  };
  for (const match of body.matchAll(BLOCK)) {
    pushLines(last, match.index);
    blocks.push({
      kind: "block",
      text: match[3]!.replace(/\n$/, ""),
      language: match[2] || null,
    });
    last = match.index + match[0].length;
  }
  pushLines(last, body.length);
  return blocks;
}

/** The message as it reads, without the markup. For places that show one plain text. */
export function messagePlainText(
  body: string,
  nameOf: (userId: string) => string,
) {
  const inline = (parts: MessageInline[]): string =>
    parts
      .map((part) => {
        if (part.kind === "mention") return `@${nameOf(part.userId)}`;
        if (part.kind === "emoji") return `:${part.name}:`;
        return "children" in part ? inline(part.children) : part.text;
      })
      .join("");
  return parseMessage(body)
    .map((block) => {
      if (block.kind === "block") return block.text;
      if (block.kind === "line") return inline(block.children);
      if (block.kind === "quote") return block.lines.map(inline).join("\n");
      return block.items
        .map((item, index) =>
          block.start === null
            ? `- ${inline(item)}`
            : `${block.start + index}. ${inline(item)}`,
        )
        .join("\n");
    })
    .join("\n");
}
