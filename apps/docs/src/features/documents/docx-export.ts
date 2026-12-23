import type { IRunOptions, ParagraphChild } from "docx";
import type { DocMark, DocNode } from "~/features/documents/doc";
import type { PageSize } from "~/features/documents/page-setup";
import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  PageBreak,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import {
  DEFAULT_FONT,
  DEFAULT_FONT_SIZE,
  MARGIN_MM,
  fontOf,
  pagePx,
  pageSizes,
  pointsOf,
} from "~/features/documents/page-setup";

/** An image ready for Word: PNG, JPEG or GIF bytes and the size in CSS pixels. */
export type LoadedImage = {
  data: Uint8Array;
  type: "png" | "jpg" | "gif";
  width: number;
  height: number;
};

/** Loads an image by its src. Returns null to leave the image out. */
export type ImageLoader = (src: string) => Promise<LoadedImage | null>;

const TWIPS_PER_MM = 1440 / 25.4;
const ORDERED = "ordered";

const HEADINGS = [
  HeadingLevel.HEADING_1,
  HeadingLevel.HEADING_2,
  HeadingLevel.HEADING_3,
  HeadingLevel.HEADING_4,
];

const ALIGNMENTS = {
  left: AlignmentType.LEFT,
  center: AlignmentType.CENTER,
  right: AlignmentType.RIGHT,
  justify: AlignmentType.JUSTIFIED,
} as const;

/** A CSS colour as six hex digits for Word, or undefined when it is not #rgb, #rrggbb or rgb(). */
export function hexColor(css: unknown) {
  if (typeof css !== "string") return undefined;
  const value = css.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(value)?.[1];
  if (hex) {
    return hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
  }
  const rgb = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(value);
  if (!rgb) return undefined;
  return rgb
    .slice(1, 4)
    .map((n) => Math.min(255, Number(n)).toString(16).padStart(2, "0"))
    .join("");
}

type Context = {
  images: Map<string, LoadedImage | null>;
  contentWidth: number;
  // Each ordered list gets its own instance, so it counts from its own start.
  nextList: number;
};

function runOptions(marks: DocMark[]): Omit<IRunOptions, "text"> {
  const options: Record<string, unknown> = {};
  for (const mark of marks) {
    switch (mark.type) {
      case "bold":
        options.bold = true;
        break;
      case "italic":
        options.italics = true;
        break;
      case "strike":
        options.strike = true;
        break;
      case "underline":
        options.underline = {};
        break;
      case "code":
        options.font = "Courier New";
        break;
      case "link":
        options.style = "Hyperlink";
        break;
      case "highlight": {
        const fill = hexColor(mark.attrs?.color) ?? "fff59d";
        options.shading = { type: ShadingType.CLEAR, fill, color: "auto" };
        break;
      }
      case "textStyle": {
        const font = fontOf(mark.attrs?.fontFamily);
        if (font) options.font = font.name;
        const points = pointsOf(mark.attrs?.fontSize);
        if (points) options.size = Math.round(points * 2);
        const color = hexColor(mark.attrs?.color);
        if (color) options.color = color;
        break;
      }
    }
  }
  return options as Omit<IRunOptions, "text">;
}

function inlineChildren(nodes: DocNode[]): ParagraphChild[] {
  const out: ParagraphChild[] = [];
  for (const node of nodes) {
    const marks = node.marks ?? [];
    if (node.type === "hardBreak") {
      out.push(new TextRun({ break: 1 }));
      continue;
    }
    if (node.type !== "text") continue;
    const run = new TextRun({ text: node.text ?? "", ...runOptions(marks) });
    const link = marks.find((mark) => mark.type === "link");
    const href = String(link?.attrs?.href ?? "");
    out.push(
      link && /^(https?:|mailto:)/i.test(href)
        ? new ExternalHyperlink({ link: href, children: [run] })
        : run,
    );
  }
  return out;
}

function alignmentOf(node: DocNode) {
  const align = node.attrs?.textAlign;
  return typeof align === "string" && align in ALIGNMENTS
    ? ALIGNMENTS[align as keyof typeof ALIGNMENTS]
    : undefined;
}

function imageParagraph(node: DocNode, ctx: Context) {
  const src = String(node.attrs?.src ?? "");
  const image = ctx.images.get(src);
  if (!image) return null;
  // A resized image keeps its width. Nothing is wider than the text column.
  const wanted = Number(node.attrs?.width) || image.width;
  const width = Math.min(wanted, ctx.contentWidth);
  const height = Math.round((image.height / image.width) * width);
  return new Paragraph({
    children: [
      new ImageRun({
        type: image.type,
        data: image.data,
        transformation: { width, height },
        altText: {
          name: "Image",
          title: String(node.attrs?.alt ?? ""),
          description: String(node.attrs?.alt ?? ""),
        },
      }),
    ],
  });
}

type ListState = {
  kind: "bullet" | "ordered";
  level: number;
  instance: number;
};

function blocks(
  nodes: DocNode[],
  ctx: Context,
  list?: ListState,
  quote = false,
): (Paragraph | Table)[] {
  return nodes.flatMap((node) => block(node, ctx, list, quote));
}

function block(
  node: DocNode,
  ctx: Context,
  list?: ListState,
  quote = false,
): (Paragraph | Table)[] {
  const children = node.content ?? [];
  const listOptions = list
    ? list.kind === "bullet"
      ? { bullet: { level: list.level } }
      : {
          numbering: {
            reference: ORDERED,
            level: list.level,
            instance: list.instance,
          },
        }
    : {};
  const quoteOptions = quote
    ? {
        indent: { left: 567 },
        border: {
          left: {
            style: BorderStyle.SINGLE,
            size: 12,
            color: "BBBBBB",
            space: 8,
          },
        },
      }
    : {};
  switch (node.type) {
    case "paragraph":
      return [
        new Paragraph({
          children: inlineChildren(children),
          alignment: alignmentOf(node),
          ...listOptions,
          ...quoteOptions,
        }),
      ];
    case "heading": {
      const level = Math.min(4, Math.max(1, Number(node.attrs?.level ?? 1)));
      return [
        new Paragraph({
          children: inlineChildren(children),
          heading: HEADINGS[level - 1],
          alignment: alignmentOf(node),
        }),
      ];
    }
    case "bulletList":
    case "orderedList": {
      const kind = node.type === "bulletList" ? "bullet" : "ordered";
      const level = list ? Math.min(8, list.level + 1) : 0;
      const instance = kind === "ordered" ? ctx.nextList++ : 0;
      return children.flatMap((item) => {
        const [first, ...rest] = item.content ?? [];
        const head = first
          ? block(first, ctx, { kind, level, instance }, quote)
          : [];
        // Only an item's first paragraph carries the bullet. Its other blocks are indented under it.
        const tail = rest.flatMap((child) =>
          child.type === "bulletList" || child.type === "orderedList"
            ? block(child, ctx, { kind, level, instance }, quote)
            : block(child, ctx, undefined, quote),
        );
        return [...head, ...tail];
      });
    }
    case "blockquote":
      return blocks(children, ctx, list, true);
    case "codeBlock": {
      const text = children.map((child) => child.text ?? "").join("");
      return text.split("\n").map(
        (line) =>
          new Paragraph({
            children: [
              new TextRun({ text: line, font: "Courier New", size: 20 }),
            ],
            shading: { type: ShadingType.CLEAR, fill: "F2F2F2", color: "auto" },
          }),
      );
    }
    case "horizontalRule":
      return [
        new Paragraph({
          border: {
            bottom: {
              style: BorderStyle.SINGLE,
              size: 6,
              color: "BBBBBB",
              space: 1,
            },
          },
        }),
      ];
    case "pageBreak":
      return [new Paragraph({ children: [new PageBreak()] })];
    case "image": {
      const paragraph = imageParagraph(node, ctx);
      return paragraph ? [paragraph] : [];
    }
    case "table":
      return [tableOf(node, ctx)];
    default:
      return blocks(children, ctx, list, quote);
  }
}

function tableOf(node: DocNode, ctx: Context) {
  const rows = (node.content ?? []).map(
    (row) =>
      new TableRow({
        children: (row.content ?? []).map((cell) => {
          const content = blocks(cell.content ?? [], ctx);
          return new TableCell({
            children: content.length > 0 ? content : [new Paragraph({})],
            columnSpan: Number(cell.attrs?.colspan) || 1,
            rowSpan: Number(cell.attrs?.rowspan) || 1,
            shading:
              cell.type === "tableHeader"
                ? { type: ShadingType.CLEAR, fill: "F2F2F2", color: "auto" }
                : undefined,
          });
        }),
      }),
  );
  return new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE } });
}

function imageSources(doc: DocNode, out = new Set<string>()) {
  if (doc.type === "image" && typeof doc.attrs?.src === "string")
    out.add(doc.attrs.src);
  for (const child of doc.content ?? []) imageSources(child, out);
  return out;
}

/** Builds a Word document. Images that fail to load are left out. */
export async function docToDocx(
  doc: DocNode,
  options: { title: string; pageSize: PageSize; loadImage: ImageLoader },
) {
  const images = new Map<string, LoadedImage | null>();
  await Promise.all(
    [...imageSources(doc)].map(async (src) => {
      images.set(src, await options.loadImage(src).catch(() => null));
    }),
  );
  const px = pagePx(options.pageSize);
  const ctx: Context = {
    images,
    contentWidth: px.width - 2 * px.margin,
    nextList: 1,
  };
  const size = pageSizes[options.pageSize];
  const margin = Math.round(MARGIN_MM * TWIPS_PER_MM);
  return new Document({
    title: options.title,
    creator: "Soroi Docs",
    styles: {
      default: {
        document: {
          run: { font: DEFAULT_FONT.name, size: DEFAULT_FONT_SIZE * 2 },
        },
      },
    },
    numbering: {
      config: [
        {
          reference: ORDERED,
          levels: Array.from({ length: 9 }, (_, level) => ({
            level,
            format: LevelFormat.DECIMAL,
            text: `%${level + 1}.`,
            alignment: AlignmentType.START,
            style: {
              paragraph: {
                indent: { left: 720 * (level + 1), hanging: 360 },
              },
            },
          })),
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: {
              width: Math.round(size.widthMm * TWIPS_PER_MM),
              height: Math.round(size.heightMm * TWIPS_PER_MM),
            },
            margin: {
              top: margin,
              right: margin,
              bottom: margin,
              left: margin,
            },
          },
        },
        children: blocks(doc.content ?? [], ctx),
      },
    ],
  });
}
