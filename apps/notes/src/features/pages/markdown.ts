import type { Token, Tokens } from "marked";
import type { DocMark, DocNode } from "~/features/pages/doc";
import { Lexer } from "marked";

// Agents read and write pages as Markdown. Page links are [[Page title]] (or [[page id]]).

const PAGE_LINK = /\[\[([^[\]\n]{1,200})\]\]/g;

/** Finds the id of a [[...]] target. Return null when no page matches. */
export type LinkResolver = (ref: string) => string | null;

type Inline = DocNode;

function textNodes(
  text: string,
  marks: DocMark[],
  resolve: LinkResolver,
  missing: Set<string>,
) {
  const nodes: Inline[] = [];
  let last = 0;
  for (const match of text.matchAll(PAGE_LINK)) {
    const ref = match[1]!.trim();
    const id = resolve(ref);
    if (!id) {
      missing.add(ref);
      continue;
    }
    if (match.index > last)
      nodes.push(textNode(text.slice(last, match.index), marks));
    nodes.push({ type: "pageLink", attrs: { id } });
    last = match.index + match[0].length;
  }
  if (last < text.length) nodes.push(textNode(text.slice(last), marks));
  return nodes;
}

function textNode(text: string, marks: DocMark[]): Inline {
  return marks.length > 0
    ? { type: "text", text, marks }
    : { type: "text", text };
}

// Inline tokens to inline nodes. Images come back apart, because the editor's image is a block.
function inlineNodes(
  tokens: Token[],
  marks: DocMark[],
  resolve: LinkResolver,
  missing: Set<string>,
): Inline[] {
  const out: Inline[] = [];
  for (const token of tokens) {
    switch (token.type) {
      case "text":
      case "escape":
      case "html": {
        const t = token as Tokens.Text;
        if (t.tokens && t.tokens.length > 0 && token.type === "text") {
          out.push(...inlineNodes(t.tokens, marks, resolve, missing));
        } else {
          out.push(...textNodes(t.text, marks, resolve, missing));
        }
        break;
      }
      case "strong":
      case "em":
      case "del": {
        const mark = { strong: "bold", em: "italic", del: "strike" }[
          token.type
        ];
        const t = token as Tokens.Strong;
        out.push(
          ...inlineNodes(
            t.tokens,
            [...marks, { type: mark }],
            resolve,
            missing,
          ),
        );
        break;
      }
      case "codespan":
        out.push(
          textNode((token as Tokens.Codespan).text, [
            ...marks,
            { type: "code" },
          ]),
        );
        break;
      case "link": {
        const t = token as Tokens.Link;
        const link = { type: "link", attrs: { href: t.href } };
        out.push(...inlineNodes(t.tokens, [...marks, link], resolve, missing));
        break;
      }
      case "image": {
        const t = token as Tokens.Image;
        out.push({ type: "image", attrs: { src: t.href, alt: t.text } });
        break;
      }
      case "br":
        out.push({ type: "hardBreak" });
        break;
      default:
        if ("text" in token && typeof token.text === "string") {
          out.push(...textNodes(token.text, marks, resolve, missing));
        }
    }
  }
  return out.filter((node) => node.type !== "text" || node.text !== "");
}

// A paragraph with images becomes paragraphs and image blocks in their order.
function paragraphs(inline: Inline[]): DocNode[] {
  const blocks: DocNode[] = [];
  let run: Inline[] = [];
  const flush = () => {
    if (run.length > 0) blocks.push({ type: "paragraph", content: run });
    run = [];
  };
  for (const node of inline) {
    if (node.type === "image") {
      flush();
      blocks.push(node);
    } else {
      run.push(node);
    }
  }
  flush();
  return blocks;
}

function blockNodes(
  tokens: Token[],
  resolve: LinkResolver,
  missing: Set<string>,
): DocNode[] {
  const out: DocNode[] = [];
  for (const token of tokens) {
    switch (token.type) {
      case "heading": {
        const t = token as Tokens.Heading;
        const content = inlineNodes(t.tokens, [], resolve, missing).filter(
          (node) => node.type !== "image",
        );
        out.push({
          type: "heading",
          attrs: { level: Math.min(3, t.depth) },
          content,
        });
        break;
      }
      case "paragraph":
      case "text": {
        const t = token as Tokens.Paragraph;
        const tokensOf = t.tokens ?? [
          { type: "text", raw: t.text, text: t.text },
        ];
        out.push(...paragraphs(inlineNodes(tokensOf, [], resolve, missing)));
        break;
      }
      case "list": {
        const t = token as Tokens.List;
        const start = typeof t.start === "number" ? t.start : 1;
        let list = null as DocNode | null;
        for (const [index, item] of t.items.entries()) {
          const content = blockNodes(item.tokens, resolve, missing);
          if (content[0]?.type !== "paragraph")
            content.unshift({ type: "paragraph" });
          const type = item.task
            ? "taskList"
            : t.ordered
              ? "orderedList"
              : "bulletList";
          if (list?.type !== type) {
            list = {
              type,
              ...(type === "orderedList"
                ? { attrs: { start: start + index } }
                : {}),
              content: [],
            };
            out.push(list);
          }
          list.content!.push(
            item.task
              ? {
                  type: "taskItem",
                  attrs: { checked: item.checked === true },
                  content,
                }
              : { type: "listItem", content },
          );
        }
        break;
      }
      case "code": {
        const t = token as Tokens.Code;
        out.push({
          type: "codeBlock",
          attrs: { language: t.lang || null },
          ...(t.text ? { content: [{ type: "text", text: t.text }] } : {}),
        });
        break;
      }
      case "blockquote": {
        const content = blockNodes(
          (token as Tokens.Blockquote).tokens,
          resolve,
          missing,
        );
        out.push({
          type: "blockquote",
          content: content.length > 0 ? content : [{ type: "paragraph" }],
        });
        break;
      }
      case "hr":
        out.push({ type: "horizontalRule" });
        break;
      case "checkbox":
      case "space":
      case "def":
        break;
      default:
        // Tables and HTML blocks have no node in the editor. They stay readable as code.
        if (token.raw.trim()) {
          out.push({
            type: "codeBlock",
            attrs: { language: null },
            content: [{ type: "text", text: token.raw.trimEnd() }],
          });
        }
    }
  }
  return out;
}

/** Markdown to the editor's doc. `missing` lists the [[...]] targets that match no page. `breaks` keeps single line breaks. */
export function markdownToDoc(
  markdown: string,
  resolve: LinkResolver,
  breaks = false,
): { doc: DocNode; missing: string[] } {
  const missing = new Set<string>();
  const content = blockNodes(
    Lexer.lex(markdown, { gfm: true, breaks }),
    resolve,
    missing,
  );
  return { doc: { type: "doc", content }, missing: [...missing] };
}

const escapeText = (text: string) => text.replace(/([\\`*_[\]])/g, "\\$1");

function markKey(mark: DocMark) {
  return mark.type === "link"
    ? `link:${String(mark.attrs?.href ?? "")}`
    : mark.type;
}

const OPEN: Record<string, string> = { bold: "**", italic: "_", strike: "~~" };

function openMark(mark: DocMark) {
  return mark.type === "link" ? "[" : (OPEN[mark.type] ?? "");
}

function closeMark(mark: DocMark) {
  return mark.type === "link"
    ? `](${String(mark.attrs?.href ?? "")})`
    : (OPEN[mark.type] ?? "");
}

// Opens and closes marks as a stack, so neighbours with shared marks stay one span: **a _b_**.
function inlineMarkdown(
  nodes: DocNode[],
  titleOf: (id: string) => string | null,
) {
  let out = "";
  const open: DocMark[] = [];
  const closeFrom = (index: number) => {
    while (open.length > index) out += closeMark(open.pop()!);
  };
  for (const node of nodes) {
    const marks = (node.marks ?? []).filter(
      (mark) => mark.type === "link" || mark.type in OPEN,
    );
    const keys = new Set(marks.map(markKey));
    const keep = open.findIndex((mark) => !keys.has(markKey(mark)));
    if (keep !== -1) closeFrom(keep);
    const openKeys = new Set(open.map(markKey));
    // Links open first, so a link around bold text reads [**a**](url).
    for (const mark of [...marks].sort((a) => (a.type === "link" ? -1 : 0))) {
      if (!openKeys.has(markKey(mark))) {
        out += openMark(mark);
        open.push(mark);
      }
    }
    if (node.type === "text") {
      const text = node.text ?? "";
      const code = node.marks?.some((mark) => mark.type === "code");
      out += code ? `\`${text}\`` : escapeText(text);
    } else if (node.type === "hardBreak") {
      out += "  \n";
    } else if (node.type === "pageLink") {
      const id = String(node.attrs?.id ?? "");
      out += `[[${titleOf(id) ?? id}]]`;
    }
  }
  closeFrom(0);
  return out;
}

const indent = (text: string, prefix: string, first = prefix) =>
  text
    .split("\n")
    .map((line, i) => (i === 0 ? first : line ? prefix : "") + line)
    .join("\n");

function blockMarkdown(
  node: DocNode,
  titleOf: (id: string) => string | null,
): string {
  const children = node.content ?? [];
  const blocks = (nodes: DocNode[], separator = "\n\n") =>
    nodes.map((child) => blockMarkdown(child, titleOf)).join(separator);
  switch (node.type) {
    case "paragraph":
      return inlineMarkdown(children, titleOf);
    case "heading":
      return `${"#".repeat(Number(node.attrs?.level ?? 1))} ${inlineMarkdown(children, titleOf)}`;
    case "bulletList":
      return children
        .map((item) => indent(blocks(item.content ?? [], "\n"), "  ", "- "))
        .join("\n");
    case "taskList":
      return children
        .map((item) =>
          indent(
            blocks(item.content ?? [], "\n"),
            "  ",
            item.attrs?.checked === true ? "- [x] " : "- [ ] ",
          ),
        )
        .join("\n");
    case "orderedList": {
      const start = Number(node.attrs?.start ?? 1);
      return children
        .map((item, i) => {
          const marker = `${start + i}. `;
          return indent(
            blocks(item.content ?? [], "\n"),
            " ".repeat(marker.length),
            marker,
          );
        })
        .join("\n");
    }
    case "blockquote":
      return indent(blocks(children), "> ");
    case "codeBlock": {
      const text = children.map((child) => child.text ?? "").join("");
      const fence = text.includes("```") ? "````" : "```";
      return `${fence}${String(node.attrs?.language ?? "")}\n${text}\n${fence}`;
    }
    case "horizontalRule":
      return "---";
    case "image":
      return `![${String(node.attrs?.alt ?? "")}](${String(node.attrs?.src ?? "")})`;
    default:
      return blocks(children);
  }
}

/** The editor's doc as Markdown. Page links become [[title]]; titleOf returns null for unknown pages. */
export function docToMarkdown(
  doc: DocNode,
  titleOf: (id: string) => string | null,
) {
  return (doc.content ?? [])
    .map((node) => blockMarkdown(node, titleOf))
    .filter((block) => block !== "")
    .join("\n\n");
}
