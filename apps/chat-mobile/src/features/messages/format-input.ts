import type { MarkKind } from "~/features/messages/message-text";
import { DELIMITERS } from "~/features/messages/message-text";

// The format buttons and suggestions work on the message's own text, where bold is **bold**.
// Pure: text and caret in, text and caret out.

export type Selection = { start: number; end: number };
export type Draft = { text: string; selection: Selection };
export type LineKind = "quote" | "bullet" | "number";

const caret = (at: number): Selection => ({ start: at, end: at });

/** Puts text in place of the selection, with the caret after it. */
export function insertText({ text, selection }: Draft, piece: string): Draft {
  return {
    text: text.slice(0, selection.start) + piece + text.slice(selection.end),
    selection: caret(selection.start + piece.length),
  };
}

/** Puts marks around the selection, or takes them away when they are there. */
export function toggleMark(draft: Draft, kind: MarkKind | "code"): Draft {
  const mark = kind === "code" ? "`" : DELIMITERS[kind];
  const { text } = draft;
  let { start, end } = draft.selection;
  // A mark next to a space is no mark, so the spaces stay outside.
  while (start < end && /\s/.test(text[start]!)) start++;
  while (end > start && /\s/.test(text[end - 1]!)) end--;
  const size = mark.length;
  if (
    text.slice(start - size, start) === mark &&
    text.slice(end, end + size) === mark
  )
    return {
      text:
        text.slice(0, start - size) +
        text.slice(start, end) +
        text.slice(end + size),
      selection: { start: start - size, end: end - size },
    };
  return {
    text:
      text.slice(0, start) +
      mark +
      text.slice(start, end) +
      mark +
      text.slice(end),
    selection: { start: start + size, end: end + size },
  };
}

const PREFIX: Record<LineKind, RegExp> = {
  quote: /^> /,
  bullet: /^- /,
  number: /^\d{1,3}\. /,
};

/** Makes the selected lines a quote or a list, or plain again when they all are one. */
export function toggleLines({ text, selection }: Draft, kind: LineKind): Draft {
  const start = text.slice(0, selection.start).lastIndexOf("\n") + 1;
  const lineEnd = text.indexOf("\n", selection.end);
  const end = lineEnd < 0 ? text.length : lineEnd;
  const lines = text.slice(start, end).split("\n");
  const on = lines.every((line) => PREFIX[kind].test(line));
  const next = lines
    .map((line, index) => {
      const plain = Object.values(PREFIX).reduce(
        (rest, prefix) => rest.replace(prefix, ""),
        line,
      );
      if (on) return plain;
      if (kind === "number") return `${index + 1}. ${plain}`;
      return (kind === "quote" ? "> " : "- ") + plain;
    })
    .join("\n");
  return {
    text: text.slice(0, start) + next + text.slice(end),
    selection: caret(start + next.length),
  };
}

/** Puts the selection into a code block of its own lines. */
export function addCodeBlock({ text, selection }: Draft): Draft {
  const before = text.slice(0, selection.start);
  const code = text.slice(selection.start, selection.end);
  const after = text.slice(selection.end);
  const open = `${before && !before.endsWith("\n") ? "\n" : ""}\`\`\`\n`;
  const close = `\n\`\`\`${after.startsWith("\n") ? "" : "\n"}`;
  return {
    text: before + open + code + close + after,
    selection: caret(before.length + open.length + code.length),
  };
}

const LINK_START = "https://";

/** [selection](https://) with the address selected, so a pasted one replaces it. */
export function addLink({ text, selection }: Draft): Draft {
  const label = text.slice(selection.start, selection.end).trim() || "link";
  const start = selection.start + label.length + 3;
  return {
    text:
      text.slice(0, selection.start) +
      `[${label}](${LINK_START})` +
      text.slice(selection.end),
    selection: { start, end: start + LINK_START.length },
  };
}

/**
 * Goes on with a list or quote after a new line, and ends it after an empty item.
 * Null when the change was not one typed line break.
 */
export function continueLines(before: string, after: string): Draft | null {
  if (after.length !== before.length + 1) return null;
  let at = 0;
  while (at < before.length && before[at] === after[at]) at++;
  // A break beside another break compares equal, so the typed one is the last of them.
  if (after[at] !== "\n") return null;
  const start = after.slice(0, at).lastIndexOf("\n") + 1;
  const line = after.slice(start, at);
  const match = /^(> |- |(\d{1,3})\. )/.exec(line);
  if (!match) return null;
  if (line === match[1])
    return {
      text: after.slice(0, start) + after.slice(at + 1),
      selection: caret(start),
    };
  const prefix = match[2] ? `${Number(match[2]) + 1}. ` : match[1]!;
  return {
    text: after.slice(0, at + 1) + prefix + after.slice(at + 1),
    selection: caret(at + 1 + prefix.length),
  };
}

// The same rules as the web's use-suggestions.ts: after a space or an opening sign, never inside a word.
const MENTION = /(?:^|[\s(]|(?<![\p{L}\p{N}])[*_~]+)@([^\s@]{0,30})$/u;
const EMOJI = /(?:^|[\s(]|(?<![\p{L}\p{N}])[*_~]+):([a-z0-9_+-]{2,30})$/iu;

export type Typed = { kind: "mention" | "emoji"; text: string };

/** The "@part" or ":part" right before the caret. */
export function typedQuery({ text, selection }: Draft): Typed | null {
  if (selection.start !== selection.end) return null;
  const before = text.slice(0, selection.start);
  const mention = MENTION.exec(before);
  if (mention) return { kind: "mention", text: mention[1]! };
  const emoji = EMOJI.exec(before);
  return emoji ? { kind: "emoji", text: emoji[1]! } : null;
}

/** Puts the picked person or emoji in place of what was typed for it. */
export function replaceTyped(draft: Draft, typed: Typed, piece: string): Draft {
  const { start } = draft.selection;
  return insertText(
    {
      text: draft.text,
      selection: { start: start - typed.text.length - 1, end: start },
    },
    piece,
  );
}
