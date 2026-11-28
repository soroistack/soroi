import { z } from "zod/v4";

// The design model. The editor, MCP and codegen all use these shapes.
// A color is "#rrggbb" or a color token reference like "$ink".

export const NODE_TYPES = [
  "frame",
  "rect",
  "ellipse",
  "text",
  "instance",
  "icon",
  "image",
] as const;
export type NodeType = (typeof NODE_TYPES)[number];

const colorSchema = z
  .string()
  .regex(
    /^(#[0-9a-fA-F]{6}|#[0-9a-fA-F]{8}|\$[a-z][a-z0-9-]*)$/,
    'Use "#rrggbb" or a color token like "$ink".',
  );

const sizingModeSchema = z.enum(["fixed", "fill", "hug"]);

export const layoutSchema = z.object({
  mode: z.enum(["row", "column"]),
  gap: z.number().min(0).max(1000).default(0),
  // Top, right, bottom, left, as in CSS.
  padding: z
    .tuple([z.number(), z.number(), z.number(), z.number()])
    .default([0, 0, 0, 0]),
  align: z.enum(["start", "center", "end", "stretch"]).default("start"),
  justify: z.enum(["start", "center", "end", "between"]).default("start"),
  wrap: z.boolean().default(false),
});
export type Layout = z.output<typeof layoutSchema>;

// Everything a node has besides its place in the tree. Flat, so MCP input and storage match.
export const nodePropsSchema = z.object({
  fill: colorSchema.optional(),
  stroke: z
    .object({ color: colorSchema, width: z.number().min(0).max(64) })
    .optional(),
  radius: z.number().min(0).max(10000).optional(),
  opacity: z.number().min(0).max(1).optional(),
  shadow: z.enum(["sm", "md", "lg"]).optional(),
  clip: z.boolean().optional(),
  layout: layoutSchema.optional(),
  // How the node sizes inside an auto layout parent. Missing means fixed.
  sizing: z.object({ w: sizingModeSchema, h: sizingModeSchema }).optional(),
  content: z.string().max(20000).optional(),
  color: colorSchema.optional(),
  fontFamily: z.string().max(80).optional(),
  fontSize: z.number().min(1).max(1000).optional(),
  fontWeight: z.number().int().min(100).max(900).optional(),
  // A multiple of the font size, like CSS unitless line-height.
  lineHeight: z.number().min(0.5).max(4).optional(),
  // In em.
  letterSpacing: z.number().min(-0.5).max(1).optional(),
  textAlign: z.enum(["left", "center", "right"]).optional(),
  textStyle: z.string().max(60).optional(),
  isComponent: z.boolean().optional(),
  description: z.string().max(2000).optional(),
  // Hidden layers stay in the file but do not draw or reach the code. Locked ones cannot be picked on the canvas.
  hidden: z.boolean().optional(),
  locked: z.boolean().optional(),
  // Icon layers: a lucide icon name like "shopping-bag", drawn in `color`.
  icon: z.string().max(80).optional(),
  strokeWidth: z.number().min(0.5).max(4).optional(),
  // Image layers.
  src: z.string().max(2000).optional(),
  alt: z.string().max(500).optional(),
  fit: z.enum(["cover", "contain"]).optional(),
  componentId: z.string().optional(),
  // Instance overrides, keyed by the id of a node inside the component.
  overrides: z
    .record(
      z.string(),
      z.object({
        content: z.string().optional(),
        fill: colorSchema.optional(),
      }),
    )
    .optional(),
});
export type NodeProps = z.output<typeof nodePropsSchema>;

export type DesignNode = {
  id: string;
  pageId: string;
  parentId: string | null;
  position: number;
  type: NodeType;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  props: NodeProps;
};

export type Page = { id: string; name: string; position: number };

export const textStyleValueSchema = z.object({
  fontFamily: z.string().max(80),
  fontSize: z.number().min(1).max(1000),
  fontWeight: z.number().int().min(100).max(900).default(400),
  lineHeight: z.number().min(0.5).max(4).default(1.5),
  letterSpacing: z.number().min(-0.5).max(1).default(0),
});
export type TextStyleValue = z.output<typeof textStyleValueSchema>;

export const tokenNameSchema = z
  .string()
  .regex(/^[a-z][a-z0-9-]*$/, "Use lower-case letters, digits and dashes.")
  .max(40);

export type ColorToken = { kind: "color"; name: string; value: string };
export type TextToken = { kind: "text"; name: string; value: TextStyleValue };
export type Token = ColorToken | TextToken;

export type DesignDocument = {
  pages: Page[];
  nodes: DesignNode[];
  tokens: Token[];
  version: number;
};

const nodeFieldsSchema = z.object({
  type: z.enum(NODE_TYPES),
  name: z.string().trim().min(1).max(120),
  x: z.number(),
  y: z.number(),
  width: z.number().min(0),
  height: z.number().min(0),
  parentId: z.string().nullable(),
  pageId: z.uuid(),
  position: z.number(),
  props: nodePropsSchema,
});

const nodeIdSchema = z.string().regex(/^[a-z0-9]{6,32}$/);

// One edit. The editor and MCP both send lists of these to applyOps.
export const opSchema = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("create"),
    node: nodeFieldsSchema.extend({ id: nodeIdSchema }),
  }),
  z.object({
    op: z.literal("update"),
    id: z.string(),
    patch: nodeFieldsSchema.partial(),
  }),
  z.object({ op: z.literal("delete"), id: z.string() }),
  z.object({
    op: z.literal("setToken"),
    token: z.discriminatedUnion("kind", [
      z.object({
        kind: z.literal("color"),
        name: tokenNameSchema,
        value: z.string().regex(/^#[0-9a-fA-F]{6,8}$/),
      }),
      z.object({
        kind: z.literal("text"),
        name: tokenNameSchema,
        value: textStyleValueSchema,
      }),
    ]),
  }),
  z.object({
    op: z.literal("deleteToken"),
    kind: z.enum(["color", "text"]),
    name: z.string(),
  }),
  z.object({
    op: z.literal("createPage"),
    id: z.uuid(),
    name: z.string().trim().min(1).max(80),
  }),
  z.object({
    op: z.literal("renamePage"),
    id: z.uuid(),
    name: z.string().trim().min(1).max(80),
  }),
  z.object({ op: z.literal("deletePage"), id: z.uuid() }),
]);
export type Op = z.output<typeof opSchema>;
export type OpInput = z.input<typeof opSchema>;

export function isContainer(node: Pick<DesignNode, "type">) {
  return node.type === "frame";
}

// Resolves "$name" through the color tokens. Unknown tokens show as a visible magenta.
export function resolveColor(color: string | undefined, tokens: Token[]) {
  if (!color) return undefined;
  if (!color.startsWith("$")) return color;
  const name = color.slice(1);
  const token = tokens.find(
    (item) => item.kind === "color" && item.name === name,
  );
  return token ? (token.value as string) : "#ff00ff";
}

export function resolveTextStyle(node: DesignNode, tokens: Token[]) {
  const style = node.props.textStyle
    ? (tokens.find(
        (item) => item.kind === "text" && item.name === node.props.textStyle,
      )?.value as TextStyleValue | undefined)
    : undefined;
  return {
    fontFamily: node.props.fontFamily ?? style?.fontFamily ?? "IBM Plex Sans",
    fontSize: node.props.fontSize ?? style?.fontSize ?? 16,
    fontWeight: node.props.fontWeight ?? style?.fontWeight ?? 400,
    lineHeight: node.props.lineHeight ?? style?.lineHeight ?? 1.5,
    letterSpacing: node.props.letterSpacing ?? style?.letterSpacing ?? 0,
  };
}

const SERIF =
  /serif|fraunces|newsreader|literata|garamond|playfair|lora|merriweather|caslon|baskerville|bodoni|young serif/i;

// The fallback stack after a family, so a serif face does not fall back to a sans one.
export function fontStack(family: string) {
  if (/mono|code/i.test(family)) return `"${family}", ui-monospace, monospace`;
  if (SERIF.test(family) && !/sans/i.test(family))
    return `"${family}", ui-serif, Georgia, serif`;
  return `"${family}", ui-sans-serif, system-ui, sans-serif`;
}
