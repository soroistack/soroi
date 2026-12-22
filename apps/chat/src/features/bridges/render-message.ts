import type {
  MarkKind,
  MessageBlock,
  MessageInline,
} from "~/features/messages/message-text";
import { parseMessage } from "~/features/messages/message-text";

/** How one service writes formatted text. */
export type Dialect = {
  // The longest text of one outside message.
  limit: number;
  escape: (text: string) => string;
  marks: Record<MarkKind, (inner: string) => string>;
  code: (text: string) => string;
  codeBlock: (text: string, language: string | null) => string;
  link: (href: string, label: string) => string;
  quote: (lines: string[]) => string;
  bullet: string;
};

type NameOf = (userId: string) => string;

function plain(parts: MessageInline[], nameOf: NameOf): string {
  return parts
    .map((part) => {
      if (part.kind === "mention") return `@${nameOf(part.userId)}`;
      if (part.kind === "emoji") return `:${part.name}:`;
      if (part.kind === "link") return part.href;
      return "children" in part ? plain(part.children, nameOf) : part.text;
    })
    .join("");
}

function renderInline(
  parts: MessageInline[],
  dialect: Dialect,
  nameOf: NameOf,
): string {
  return parts
    .map((part) => {
      switch (part.kind) {
        case "text":
          return dialect.escape(part.text);
        case "mention":
          return dialect.escape(`@${nameOf(part.userId)}`);
        case "emoji":
          return dialect.escape(`:${part.name}:`);
        case "code":
          return dialect.code(part.text);
        case "link":
          return dialect.link(
            part.href,
            renderInline(part.children, dialect, nameOf),
          );
        default:
          return dialect.marks[part.kind](
            renderInline(part.children, dialect, nameOf),
          );
      }
    })
    .join("");
}

function renderBlock(block: MessageBlock, dialect: Dialect, nameOf: NameOf) {
  const inline = (parts: MessageInline[]) =>
    renderInline(parts, dialect, nameOf);
  switch (block.kind) {
    case "line":
      return inline(block.children);
    case "quote":
      return dialect.quote(block.lines.map(inline));
    case "list":
      return block.items
        .map(
          (item, index) =>
            `${block.start === null ? dialect.bullet : `${block.start + index}.`} ${inline(item)}`,
        )
        .join("\n");
    case "block":
      return dialect.codeBlock(block.text, block.language);
  }
}

// Near the middle, at a line break or a space when there is one.
function cutText(text: string): [string, string] {
  const middle = Math.floor(text.length / 2);
  const line = text.lastIndexOf("\n", middle);
  const space = text.lastIndexOf(" ", middle);
  const at = line > 0 ? line : space > 0 ? space : middle;
  const skip = at === middle ? 0 : 1;
  return [text.slice(0, at), text.slice(at + skip)];
}

function cutBlock(block: MessageBlock, nameOf: NameOf): MessageBlock[] {
  if (block.kind === "block")
    return cutText(block.text).map((text) => ({ ...block, text }));
  if (block.kind === "quote" && block.lines.length > 1) {
    const middle = Math.floor(block.lines.length / 2);
    return [
      { ...block, lines: block.lines.slice(0, middle) },
      { ...block, lines: block.lines.slice(middle) },
    ];
  }
  if (block.kind === "list" && block.items.length > 1) {
    const middle = Math.floor(block.items.length / 2);
    return [
      { ...block, items: block.items.slice(0, middle) },
      {
        ...block,
        start: block.start === null ? null : block.start + middle,
        items: block.items.slice(middle),
      },
    ];
  }
  // One line over the limit keeps its words and loses its marks.
  const parts =
    block.kind === "line"
      ? block.children
      : block.kind === "quote"
        ? block.lines[0]!
        : block.items[0]!;
  return cutText(plain(parts, nameOf)).map((text) => ({
    kind: "line",
    children: [{ kind: "text", text }],
  }));
}

/** A Chat message as one or more texts of an outside service, none over its limit. */
export function renderMessage(body: string, dialect: Dialect, nameOf: NameOf) {
  const fit = (block: MessageBlock): string[] => {
    const text = renderBlock(block, dialect, nameOf);
    return text.length <= dialect.limit
      ? [text]
      : cutBlock(block, nameOf).flatMap(fit);
  };
  const texts: string[] = [];
  for (const text of parseMessage(body).flatMap(fit)) {
    const last = texts.at(-1);
    if (last !== undefined && last.length + 1 + text.length <= dialect.limit)
      texts[texts.length - 1] = `${last}\n${text}`;
    else texts.push(text);
  }
  return texts.map((text) => text.trim()).filter(Boolean);
}
