import type { DocMark, DocNode } from "~/features/doc/doc";
import { sameDoc } from "~/features/doc/doc";

// The native editor (react-native-enriched-html) reads and writes a small HTML dialect:
// <p>, <h1>-<h6>, <ul>/<ol> with <li>, <ul data-type="checkbox"> with <li checked>, <blockquote> and
// <codeblock> holding <p> lines, <br> for an empty line, and inline <b> <i> <u> <s> <code> <a href>
// <mention> <img>. This module converts it to and from the doc format. A page opens for editing only when its doc survives the round trip.

/** How the editor shows page links and images. */
export type Refs = {
  /** The title of a linked page. */
  title: (id: string) => string;
  /** The address the editor loads an image from. */
  uri: (src: string) => string;
  /** The stored image source for an editor address. The inverse of `uri`. */
  src: (uri: string) => string;
  /** The size the editor shows an image at. */
  size: (src: string) => { width: number; height: number };
  /** The alt text and title of an image. The editor has no place for them, so they come from the saved doc. */
  image?: (src: string) => ImageText;
};

type ImageText = { alt: unknown; title: unknown };

/** The alt text and title of each image in the doc, by source. */
export function imageText(doc: DocNode) {
  const texts = new Map<string, ImageText>();
  const walk = (node: DocNode) => {
    if (node.type === "image" && typeof node.attrs?.src === "string") {
      texts.set(node.attrs.src, {
        alt: node.attrs.alt ?? null,
        title: node.attrs.title ?? null,
      });
    }
    node.content?.forEach(walk);
  };
  walk(doc);
  return (src: string): ImageText =>
    texts.get(src) ?? { alt: null, title: null };
}

export const LINK_INDICATOR = "[[";

const LINK_ATTRS = {
  target: "_blank",
  rel: "noopener noreferrer nofollow",
  class: null,
};

const MARK_TAGS: [string, string][] = [
  ["bold", "b"],
  ["italic", "i"],
  ["underline", "u"],
  ["strike", "s"],
  ["code", "code"],
];

// ---------- doc to HTML ----------

function escapeText(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/ {2,}/g, (run) => "&nbsp;".repeat(run.length - 1) + " ");
}

function escapeAttr(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function inlineToHtml(nodes: DocNode[] | undefined, refs: Refs) {
  let out = "";
  for (const node of nodes ?? []) {
    if (node.type === "text") {
      const marks = node.marks ?? [];
      const link = marks.find((m) => m.type === "link");
      let open = "";
      let close = "";
      if (link) {
        open += `<a href="${escapeAttr(String(link.attrs?.href ?? ""))}">`;
        close = "</a>" + close;
      }
      for (const [type, tag] of MARK_TAGS) {
        if (!marks.some((m) => m.type === type)) continue;
        open += `<${tag}>`;
        close = `</${tag}>` + close;
      }
      out += open + escapeText(node.text ?? "") + close;
    } else if (node.type === "pageLink") {
      const id = String(node.attrs?.id ?? "");
      const title = escapeAttr(refs.title(id) || "Untitled");
      out += `<mention text="${title}" indicator="${LINK_INDICATOR}" id="${escapeAttr(id)}">${title}</mention>`;
    } else {
      // A hard break or an unknown inline node. It does not survive the round trip, so the page stays read-only.
      out += "<br>";
    }
  }
  return out;
}

function paragraph(tag: string, node: DocNode, refs: Refs) {
  if (!node.content?.length)
    return tag === "p" ? "<br>\n" : `<${tag}></${tag}>\n`;
  return `<${tag}>${inlineToHtml(node.content, refs)}</${tag}>\n`;
}

function blockToHtml(node: DocNode, refs: Refs): string {
  switch (node.type) {
    case "paragraph":
      return paragraph("p", node, refs);
    case "heading": {
      const level = Math.min(Math.max(Number(node.attrs?.level ?? 1), 1), 3);
      return paragraph(`h${level}`, node, refs);
    }
    case "bulletList":
    case "taskList":
    case "orderedList": {
      const tag = node.type === "orderedList" ? "ol" : "ul";
      const type = node.type === "taskList" ? ' data-type="checkbox"' : "";
      const items = (node.content ?? []).map((item) => {
        const first = item.content?.[0];
        // The editor has one paragraph per item. More blocks fall out of the item and fail the round trip.
        const rest = (item.content ?? [])
          .slice(1)
          .map((b) => blockToHtml(b, refs));
        const checked = item.attrs?.checked === true ? " checked" : "";
        return `<li${checked}>${inlineToHtml(first?.content, refs)}</li>\n${rest.join("")}`;
      });
      return `<${tag}${type}>\n${items.join("")}</${tag}>\n`;
    }
    case "blockquote":
      return `<blockquote>\n${(node.content ?? []).map((b) => blockToHtml(b, refs)).join("")}</blockquote>\n`;
    case "codeBlock": {
      const text = (node.content ?? []).map((t) => t.text ?? "").join("");
      const lines = text
        .split("\n")
        .map((l) => (l ? `<p>${escapeText(l)}</p>\n` : "<br>\n"));
      return `<codeblock>\n${lines.join("")}</codeblock>\n`;
    }
    case "image": {
      const src = String(node.attrs?.src ?? "");
      const { width, height } = refs.size(src);
      return `<p><img src="${escapeAttr(refs.uri(src))}" width="${width}" height="${height}"/></p>\n`;
    }
    default:
      // A horizontal rule or another block the editor lacks. It fails the round trip.
      return `<p>${escapeText(node.type)}</p>\n`;
  }
}

export function docToHtml(doc: DocNode, refs: Refs) {
  const body = (doc.content ?? []).map((b) => blockToHtml(b, refs)).join("");
  return `<html>\n${body || "<p></p>\n"}</html>`;
}

// ---------- HTML to doc ----------

type Token =
  | {
      kind: "open";
      tag: string;
      attrs: Record<string, string>;
      selfClosing: boolean;
    }
  | { kind: "close"; tag: string }
  | { kind: "text"; text: string };

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  // The editor writes runs of spaces as &nbsp; and a real no-break space as &#160;.
  nbsp: " ",
};

export function decode(text: string) {
  return text.replace(
    /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,
    (whole, name: string) => {
      if (name[0] === "#") {
        const code =
          name[1] === "x" || name[1] === "X"
            ? parseInt(name.slice(2), 16)
            : parseInt(name.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
      }
      return ENTITIES[name.toLowerCase()] ?? whole;
    },
  );
}

function tokenize(html: string): Token[] {
  const tokens: Token[] = [];
  const re =
    /<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:\s+[^\s=/>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+)/g;
  for (const m of html.matchAll(re)) {
    if (m[5] !== undefined) {
      tokens.push({ kind: "text", text: decode(m[5]) });
      continue;
    }
    const tag = (m[2] ?? "").toLowerCase();
    if (m[1]) {
      tokens.push({ kind: "close", tag });
      continue;
    }
    const attrs: Record<string, string> = {};
    for (const a of (m[3] ?? "").matchAll(
      /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g,
    )) {
      attrs[(a[1] ?? "").toLowerCase()] = decode(a[2] ?? a[3] ?? a[4] ?? "");
    }
    tokens.push({
      kind: "open",
      tag,
      attrs,
      selfClosing: m[4] === "/" || tag === "br" || tag === "img",
    });
  }
  return tokens;
}

const INLINE_MARKS: Record<string, string> = {
  b: "bold",
  strong: "bold",
  i: "italic",
  em: "italic",
  u: "underline",
  s: "strike",
  strike: "strike",
  del: "strike",
  code: "code",
};

/** Splits a block at its images: the editor keeps images inline, the doc keeps them as blocks. */
function splitAtImages(block: DocNode): DocNode[] {
  const parts: DocNode[] = [];
  let run: DocNode[] = [];
  let sawImage = false;
  const flush = () => {
    if (run.length > 0) parts.push({ ...block, content: run });
    run = [];
  };
  for (const child of block.content ?? []) {
    if (child.type === "image") {
      flush();
      parts.push(child);
      sawImage = true;
    } else {
      run.push(child);
    }
  }
  if (!sawImage) return [block];
  flush();
  return parts;
}

export function htmlToDoc(
  html: string,
  refs: Pick<Refs, "src" | "image">,
): DocNode {
  const top: DocNode[] = [];
  let quote: DocNode | null = null;
  let list: DocNode | null = null;
  let code: string[] | null = null;
  let codeLine: string | null = null;
  let block: DocNode | null = null;
  let item: DocNode | null = null;
  const marks: (DocMark | null)[] = [];
  let mention = 0;

  const parent = () => (quote ? (quote.content ??= []) : top);
  const closeBlock = () => {
    if (!block) return;
    const parts = splitAtImages(block);
    if (item && list) {
      const [first, ...rest] = parts;
      const lead =
        first?.type === "paragraph"
          ? [first, ...rest]
          : [{ type: "paragraph" }, ...parts];
      (list.content ??= []).push({ ...item, content: lead });
    } else {
      parent().push(...parts);
    }
    block = null;
    item = null;
  };
  const addInline = (node: DocNode) => {
    if (!block) block = { type: "paragraph" };
    (block.content ??= []).push(node);
  };

  for (const token of tokenize(html)) {
    if (token.kind === "text") {
      if (mention > 0) continue;
      if (code && codeLine !== null) codeLine += token.text;
      else if (block) {
        const active = marks.filter((m): m is DocMark => m !== null);
        addInline({
          type: "text",
          text: token.text,
          ...(active.length ? { marks: active.map((m) => ({ ...m })) } : {}),
        });
      } else if (token.text.trim())
        addInline({ type: "text", text: token.text });
      continue;
    }
    const { tag } = token;
    if (token.kind === "close") {
      if (tag === "mention") mention = Math.max(0, mention - 1);
      else if (tag in INLINE_MARKS || tag === "a" || tag === "span")
        marks.pop();
      else if (code && tag === "p") {
        code.push(codeLine ?? "");
        codeLine = null;
      } else if (tag === "codeblock" && code) {
        const text = code.join("\n");
        parent().push({
          type: "codeBlock",
          attrs: { language: null },
          ...(text ? { content: [{ type: "text", text }] } : {}),
        });
        code = null;
      } else if (/^(p|h[1-6]|li)$/.test(tag)) closeBlock();
      else if (tag === "ul" || tag === "ol") {
        closeBlock();
        list = null;
      } else if (tag === "blockquote") {
        closeBlock();
        quote = null;
      }
      continue;
    }
    const { attrs } = token;
    if (tag === "html" || tag === "body") continue;
    if (code) {
      if (tag === "p") codeLine = "";
      else if (tag === "br") code.push("");
      continue;
    }
    if (tag === "p" || /^h[1-6]$/.test(tag)) {
      closeBlock();
      block =
        tag === "p"
          ? { type: "paragraph" }
          : { type: "heading", attrs: { level: Math.min(Number(tag[1]), 3) } };
    } else if (tag === "li") {
      closeBlock();
      block = { type: "paragraph" };
      item =
        list?.type === "taskList"
          ? { type: "taskItem", attrs: { checked: "checked" in attrs } }
          : { type: "listItem" };
    } else if (tag === "ul" || tag === "ol") {
      closeBlock();
      list =
        tag === "ul"
          ? {
              type:
                attrs["data-type"] === "checkbox" ? "taskList" : "bulletList",
            }
          : { type: "orderedList", attrs: { start: 1, type: null } };
      parent().push(list);
    } else if (tag === "blockquote") {
      closeBlock();
      quote = { type: "blockquote" };
      top.push(quote);
    } else if (tag === "codeblock") {
      closeBlock();
      code = [];
    } else if (tag === "br") {
      // The editor has no line break inside a block: a <br> there starts a new line, like Enter.
      if (block?.content?.length) closeBlock();
      else if (!block) parent().push({ type: "paragraph" });
    } else if (tag === "img") {
      const src = refs.src(attrs.src ?? "");
      addInline({
        type: "image",
        attrs: { src, ...(refs.image?.(src) ?? { alt: null, title: null }) },
      });
    } else if (tag === "mention") {
      if (attrs.id) addInline({ type: "pageLink", attrs: { id: attrs.id } });
      if (!token.selfClosing) mention += 1;
    } else if (tag === "a") {
      marks.push({
        type: "link",
        attrs: { href: attrs.href ?? "", ...LINK_ATTRS },
      });
    } else if (tag in INLINE_MARKS) {
      marks.push({ type: INLINE_MARKS[tag] as string });
    } else if (tag === "span") {
      marks.push(null);
    }
  }
  closeBlock();
  return { type: "doc", content: top };
}

export function visibleText(html: string) {
  return decode(
    html
      .replace(/<\/?(?:html|ul|ol|blockquote|codeblock)\b[^>]*>\n?/g, "")
      .replace(/<img\b[^>]*>/g, "#")
      .replace(/<[^>]*>/g, ""),
  ).replace(/\n$/, "");
}

/** The editor HTML of a doc, or null when the editor would change the doc. */
export function editableHtml(doc: DocNode, refs: Refs) {
  const html = docToHtml(doc, refs);
  return sameDoc(htmlToDoc(html, refs), doc) ? html : null;
}
