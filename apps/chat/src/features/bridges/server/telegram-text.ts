import type { Dialect } from "~/features/bridges/render-message";

const escapeHtml = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const escapeAttribute = (text: string) =>
  escapeHtml(text).replaceAll('"', "&quot;");

// Telegram's HTML. A text can have 4096 characters; the sender's name goes in front of it.
export const telegramHtml: Dialect = {
  limit: 3900,
  escape: escapeHtml,
  marks: {
    bold: (inner) => `<b>${inner}</b>`,
    italic: (inner) => `<i>${inner}</i>`,
    strike: (inner) => `<s>${inner}</s>`,
  },
  code: (text) => `<code>${escapeHtml(text)}</code>`,
  codeBlock: (text, language) =>
    language
      ? `<pre><code class="language-${escapeAttribute(language)}">${escapeHtml(text)}</code></pre>`
      : `<pre>${escapeHtml(text)}</pre>`,
  link: (href, label) => `<a href="${escapeAttribute(href)}">${label}</a>`,
  quote: (lines) => `<blockquote>${lines.join("\n")}</blockquote>`,
  bullet: "•",
};

/** The sender's name in front of a rendered text. */
export function withName(name: string, html: string) {
  const gap = /^<(pre|blockquote)/.test(html) ? "\n" : " ";
  return `<b>${escapeHtml(name)}:</b>${gap}${html}`;
}

export type TelegramEntity = {
  type: string;
  // In UTF-16 units, like JavaScript strings.
  offset: number;
  length: number;
  url?: string;
  language?: string;
};

const MARKS: Record<string, string> = {
  bold: "**",
  italic: "_",
  strikethrough: "~~",
};

// Chat's marks work inside one line and next to a word, so each line gets its own pair.
function mark(text: string, sign: string) {
  return text
    .split("\n")
    .map((line) =>
      line.replace(/^(\s*)(.*?)(\s*)$/, (_all, before, inner, after) =>
        inner ? `${before}${sign}${inner}${sign}${after}` : line,
      ),
    )
    .join("\n");
}

function apply(entity: TelegramEntity, raw: string, inner: string) {
  if (entity.type === "code")
    return raw.includes("`") || raw.includes("\n") ? raw : `\`${raw}\``;
  if (entity.type === "pre") {
    const fence = "`".repeat(raw.includes("```") ? 4 : 3);
    return `${fence}${entity.language ?? ""}\n${raw}\n${fence}`;
  }
  if (entity.type === "text_link" && entity.url && !raw.includes("\n"))
    return `[${raw.replace(/[[\]]/g, "")}](${entity.url})`;
  if (entity.type.endsWith("blockquote"))
    return inner
      .split("\n")
      .map((line) => `> ${line}`)
      .join("\n");
  const sign = MARKS[entity.type];
  return sign ? mark(inner, sign) : inner;
}

/** Telegram's text and entities as a Chat message. Entities can hold each other but never cross. */
export function fromTelegram(text: string, entities: TelegramEntity[] = []) {
  const sorted = [...entities].sort(
    (a, b) => a.offset - b.offset || b.length - a.length,
  );
  const render = (from: number, to: number, inside: TelegramEntity[]) => {
    let result = "";
    let at = from;
    for (let index = 0; index < inside.length;) {
      const entity = inside[index]!;
      const end = Math.min(entity.offset + entity.length, to);
      let next = index + 1;
      while (next < inside.length && inside[next]!.offset < end) next++;
      result += text.slice(at, entity.offset);
      result += apply(
        entity,
        text.slice(entity.offset, end),
        render(entity.offset, end, inside.slice(index + 1, next)),
      );
      at = end;
      index = next;
    }
    return result + text.slice(at, to);
  };
  return render(0, text.length, sorted);
}
