// A small Markdown subset for assistant replies. It builds data, never HTML, so model output cannot inject markup.
export type Inline =
  | { type: "text"; text: string }
  | { type: "strong"; text: string }
  | { type: "em"; text: string }
  | { type: "code"; text: string }
  | { type: "link"; text: string; href: string };

export type Block =
  | { type: "paragraph"; inlines: Inline[] }
  | { type: "heading"; inlines: Inline[] }
  | { type: "list"; ordered: boolean; items: Inline[][] }
  | { type: "code"; text: string };

const INLINE_PATTERN =
  /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\*[^*\n]+\*|_[^_\n]+_)|(\[[^\]\n]+\]\([^)\s]+\))/g;

// Only web links and Orbit paths. javascript: and data: links stay plain text.
export function safeHref(href: string) {
  if (/^https?:\/\//i.test(href)) return href;
  if (href.startsWith("/") && !href.startsWith("//")) return href;
  return null;
}

export function parseInline(text: string): Inline[] {
  const inlines: Inline[] = [];
  let last = 0;
  for (const match of text.matchAll(INLINE_PATTERN)) {
    const [token] = match;
    const index = match.index;
    if (index > last) {
      inlines.push({ type: "text", text: text.slice(last, index) });
    }
    if (match[1]) {
      inlines.push({ type: "code", text: token.slice(1, -1) });
    } else if (match[2]) {
      inlines.push({ type: "strong", text: token.slice(2, -2) });
    } else if (match[3]) {
      inlines.push({ type: "em", text: token.slice(1, -1) });
    } else {
      const split = token.indexOf("](");
      const label = token.slice(1, split);
      const href = safeHref(token.slice(split + 2, -1));
      inlines.push(
        href
          ? { type: "link", text: label, href }
          : { type: "text", text: label },
      );
    }
    last = index + token.length;
  }
  if (last < text.length)
    inlines.push({ type: "text", text: text.slice(last) });
  return inlines;
}

const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
const HEADING = /^#{1,6}\s+(.*)$/;

export function parseMarkdown(source: string): Block[] {
  const blocks: Block[] = [];
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  let paragraph: string[] = [];

  const flush = () => {
    if (paragraph.length > 0) {
      blocks.push({
        type: "paragraph",
        inlines: parseInline(paragraph.join(" ")),
      });
      paragraph = [];
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    if (line.trimStart().startsWith("```")) {
      flush();
      const code: string[] = [];
      i += 1;
      while (
        i < lines.length &&
        !(lines[i] ?? "").trimStart().startsWith("```")
      ) {
        code.push(lines[i] ?? "");
        i += 1;
      }
      blocks.push({ type: "code", text: code.join("\n") });
      continue;
    }
    const bullet = BULLET.exec(line);
    const numbered = bullet ? null : NUMBERED.exec(line);
    const item = bullet ?? numbered;
    if (item) {
      flush();
      const ordered = numbered !== null;
      const previous = blocks.at(-1);
      const inlines = parseInline(item[1] ?? "");
      if (previous?.type === "list" && previous.ordered === ordered) {
        previous.items.push(inlines);
      } else {
        blocks.push({ type: "list", ordered, items: [inlines] });
      }
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      flush();
      blocks.push({ type: "heading", inlines: parseInline(heading[1] ?? "") });
      continue;
    }
    if (line.trim() === "") {
      flush();
      continue;
    }
    paragraph.push(line.trim());
  }
  flush();
  return blocks;
}
