import type { Token, Tokens } from "marked";
import type { DocMark, DocNode } from "~/features/documents/doc";
import { Lexer } from "marked";

// Agents read and write documents as Markdown. Tables are GFM tables. A line with only
// "\pagebreak" is a page break. Fonts, colours and alignment do not survive a Markdown round trip.

export const PAGE_BREAK = "\\pagebreak";

function textNode(text: string, marks: DocMark[]): DocNode {
  return marks.length > 0
    ? { type: "text", text, marks }
    : { type: "text", text };
}

// Inline tokens to inline nodes. Images come back apart, because the editor's image is a block.
function inlineNodes(tokens: Token[], marks: DocMark[]): DocNode[] {
  const out: DocNode[] = [];
  for (const token of tokens) {
    switch (token.type) {
      case "text":
      case "escape":
      case "html": {
        const t = token as Tokens.Text;
        if (t.tokens && t.tokens.length > 0 && token.type === "text") {
          out.push(...inlineNodes(t.tokens, marks));
        } else {
          out.push(textNode(t.text, marks));
        }
        break;
      }
      case "strong":
      case "em":
      case "del": {
        const mark = { strong: "bold", em: "italic", del: "strike" }[
          token.type
        ];
        out.push(
          ...inlineNodes((token as Tokens.Strong).tokens, [
            ...marks,
            { type: mark },
          ]),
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
        out.push(...inlineNodes(t.tokens, [...marks, link]));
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
          out.push(textNode(token.text, marks));
        }
    }
  }
  return out.filter((node) => node.type !== "text" || node.text !== "");
}

// A paragraph with images becomes paragraphs and image blocks in their order.
function paragraphs(inline: DocNode[]): DocNode[] {
  const blocks: DocNode[] = [];
  let run: DocNode[] = [];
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

function cellNode(
  type: "tableHeader" | "tableCell",
  cell: Tokens.TableCell,
): DocNode {
  const inline = inlineNodes(cell.tokens, []).filter(
    (node) => node.type !== "image",
  );
  const paragraph: DocNode =
    inline.length > 0
      ? { type: "paragraph", content: inline }
      : { type: "paragraph" };
  if (cell.align) paragraph.attrs = { textAlign: cell.align };
  return { type, attrs: { colspan: 1, rowspan: 1 }, content: [paragraph] };
}

function blockNodes(tokens: Token[]): DocNode[] {
  const out: DocNode[] = [];
  for (const token of tokens) {
    switch (token.type) {
      case "heading": {
        const t = token as Tokens.Heading;
        out.push({
          type: "heading",
          attrs: { level: Math.min(4, t.depth) },
          content: inlineNodes(t.tokens, []).filter(
            (node) => node.type !== "image",
          ),
        });
        break;
      }
      case "paragraph":
      case "text": {
        const t = token as Tokens.Paragraph;
        if (t.text.trim() === PAGE_BREAK) {
          out.push({ type: "pageBreak" });
          break;
        }
        const tokensOf = t.tokens ?? [
          { type: "text", raw: t.text, text: t.text },
        ];
        out.push(...paragraphs(inlineNodes(tokensOf, [])));
        break;
      }
      case "list": {
        const t = token as Tokens.List;
        const items = t.items.map((item) => {
          const content = blockNodes(item.tokens);
          if (content[0]?.type !== "paragraph")
            content.unshift({ type: "paragraph" });
          return { type: "listItem", content };
        });
        out.push(
          t.ordered
            ? {
                type: "orderedList",
                attrs: { start: typeof t.start === "number" ? t.start : 1 },
                content: items,
              }
            : { type: "bulletList", content: items },
        );
        break;
      }
      case "table": {
        const t = token as Tokens.Table;
        const header = {
          type: "tableRow",
          content: t.header.map((cell) => cellNode("tableHeader", cell)),
        };
        const rows = t.rows.map((row) => ({
          type: "tableRow",
          content: row.map((cell) => cellNode("tableCell", cell)),
        }));
        out.push({ type: "table", content: [header, ...rows] });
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
        const content = blockNodes((token as Tokens.Blockquote).tokens);
        out.push({
          type: "blockquote",
          content: content.length > 0 ? content : [{ type: "paragraph" }],
        });
        break;
      }
      case "hr":
        out.push({ type: "horizontalRule" });
        break;
      case "space":
      case "def":
        break;
      default:
        // HTML blocks have no node in the editor. They stay readable as code.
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

/** Markdown to the editor's doc. */
export function markdownToDoc(markdown: string): DocNode {
  return {
    type: "doc",
    content: blockNodes(Lexer.lex(markdown, { gfm: true })),
  };
}

// An imported .md file often points at images next to it, which cannot load here.
const LOADABLE_IMAGE = /^(https?:|data:image\/|\/files\/)/;

/** A .md file as a new document: its name is the title. */
export async function importMarkdown(file: File) {
  const doc = markdownToDoc(await file.text());
  const content = doc.content?.filter(
    (node) =>
      node.type !== "image" ||
      LOADABLE_IMAGE.test(String(node.attrs?.src ?? "")),
  );
  return {
    title: file.name.replace(/\.(md|markdown)$/i, "").slice(0, 200),
    body: { ...doc, content },
  };
}

const escapeText = (text: string) => text.replace(/([\\`*_[\]|])/g, "\\$1");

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
function inlineMarkdown(nodes: DocNode[]) {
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

// A table cell holds blocks, a Markdown cell one line. Blocks join with a <br>.
function cellMarkdown(cell: DocNode) {
  return (cell.content ?? [])
    .map((block) => blockMarkdown(block).replace(/\n+/g, " "))
    .join("<br>");
}

function tableMarkdown(table: DocNode) {
  const rows = (table.content ?? []).map((row) =>
    (row.content ?? []).map(cellMarkdown),
  );
  const width = Math.max(1, ...rows.map((row) => row.length));
  const line = (cells: string[]) =>
    `| ${Array.from({ length: width }, (_, i) => cells[i] ?? "").join(" | ")} |`;
  const [head = [], ...body] = rows;
  return [line(head), line(Array(width).fill("---")), ...body.map(line)].join(
    "\n",
  );
}

function blockMarkdown(node: DocNode): string {
  const children = node.content ?? [];
  const blocks = (nodes: DocNode[], separator = "\n\n") =>
    nodes.map(blockMarkdown).join(separator);
  switch (node.type) {
    case "paragraph":
      return inlineMarkdown(children);
    case "heading":
      return `${"#".repeat(Number(node.attrs?.level ?? 1))} ${inlineMarkdown(children)}`;
    case "bulletList":
      return children
        .map((item) => indent(blocks(item.content ?? [], "\n"), "  ", "- "))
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
    case "table":
      return tableMarkdown(node);
    case "horizontalRule":
      return "---";
    case "pageBreak":
      return PAGE_BREAK;
    case "image":
      return `![${String(node.attrs?.alt ?? "")}](${String(node.attrs?.src ?? "")})`;
    default:
      return blocks(children);
  }
}

/** The editor's doc as Markdown. */
export function docToMarkdown(doc: DocNode) {
  return (doc.content ?? [])
    .map(blockMarkdown)
    .filter((block) => block !== "")
    .join("\n\n");
}
