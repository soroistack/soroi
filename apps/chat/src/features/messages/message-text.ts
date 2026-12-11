// The small formatting a message supports: mentions, links, workspace :emojis:, `code` and ``` blocks.
// Everything else is plain text with its line breaks.

export type MessagePart =
  | { kind: "text"; text: string }
  | { kind: "mention"; userId: string }
  | { kind: "link"; href: string; text: string }
  | { kind: "emoji"; name: string }
  | { kind: "code"; text: string }
  | { kind: "block"; text: string };

const BLOCK = /```(?:[^\n`]*\n)?([\s\S]*?)```/g;
const INLINE =
  /<@([0-9a-f-]{36})>|`([^`\n]+)`|(https?:\/\/[^\s<>"]+)|:([a-z0-9][a-z0-9_+-]{1,31}):/g;

const count = (text: string, char: string) => text.split(char).length - 1;

// A link ends before trailing punctuation, so "see https://soroi.dev." links without the dot.
// A ")" stays when it closes a "(" in the link, like in Wikipedia links.
function trimLink(url: string) {
  let end = url.length;
  while (end > 0) {
    const char = url[end - 1]!;
    const part = url.slice(0, end);
    if (".,;:!?'\"]".includes(char)) end--;
    else if (char === ")" && count(part, ")") > count(part, "(")) end--;
    else break;
  }
  return { href: url.slice(0, end), rest: url.slice(end) };
}

function inlineParts(text: string): MessagePart[] {
  const parts: MessagePart[] = [];
  let last = 0;
  const push = (value: string) => {
    if (!value) return;
    const prev = parts[parts.length - 1];
    if (prev?.kind === "text") prev.text += value;
    else parts.push({ kind: "text", text: value });
  };
  for (const match of text.matchAll(INLINE)) {
    push(text.slice(last, match.index));
    last = match.index + match[0].length;
    if (match[1]) parts.push({ kind: "mention", userId: match[1] });
    else if (match[2]) parts.push({ kind: "code", text: match[2] });
    else if (match[3]) {
      const { href, rest } = trimLink(match[3]);
      parts.push({ kind: "link", href, text: href });
      push(rest);
    } else if (match[4]) parts.push({ kind: "emoji", name: match[4] });
  }
  push(text.slice(last));
  return parts;
}

export function parseMessage(body: string): MessagePart[] {
  const parts: MessagePart[] = [];
  let last = 0;
  for (const match of body.matchAll(BLOCK)) {
    parts.push(...inlineParts(body.slice(last, match.index)));
    parts.push({ kind: "block", text: match[1]!.replace(/\n$/, "") });
    last = match.index + match[0].length;
  }
  parts.push(...inlineParts(body.slice(last)));
  return parts;
}
