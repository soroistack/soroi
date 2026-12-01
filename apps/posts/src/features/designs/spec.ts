import { z } from "zod/v4";
import { FORMATS, formatById } from "~/features/export/formats";

// A design is an open canvas: a background and any number of elements, placed freely.
// Positions are pixels of the design's main size. Other sizes are laid out from it (layout.ts).

export const FONTS = {
  instrument: {
    label: "Instrument Sans",
    family: '"Instrument Sans Variable"',
  },
  geist: { label: "Geist", family: '"Geist Variable"' },
  bricolage: { label: "Bricolage", family: '"Bricolage Grotesque Variable"' },
  fraunces: { label: "Fraunces", family: '"Fraunces Variable"' },
  "space-grotesk": {
    label: "Space Grotesk",
    family: '"Space Grotesk Variable"',
  },
  archivo: { label: "Archivo", family: '"Archivo Variable"' },
  "dm-serif": { label: "DM Serif", family: '"DM Serif Display"' },
  unbounded: { label: "Unbounded", family: '"Unbounded Variable"' },
  "sofia-condensed": {
    label: "Sofia Condensed",
    family: '"Sofia Sans Semi Condensed Variable"',
  },
} as const;

export type FontId = keyof typeof FONTS;
export const FONT_IDS = Object.keys(FONTS) as [FontId, ...FontId[]];

// Language tokens. A design that uses them restyles when its design language changes.
export const COLOR_TOKENS = [
  "background",
  "surface",
  "ink",
  "muted",
  "accent",
  "accentInk",
] as const;
export type ColorToken = (typeof COLOR_TOKENS)[number];
export const FONT_TOKENS = ["$headline", "$body"] as const;

// Text that comes from the picked copy, the post or the design language instead of the element.
export const BINDS = [
  "kicker",
  "headline",
  "body",
  "cta",
  "point1",
  "point1Text",
  "point2",
  "point2Text",
  "point3",
  "point3Text",
  "brand",
  "footer",
] as const;
export type Bind = (typeof BINDS)[number];

export const FORMAT_IDS = FORMATS.map((format) => format.id) as [
  string,
  ...string[],
];

const HEX = /^#[0-9a-f]{6}$/i;
const TOKEN_COLORS = COLOR_TOKENS.map((token) => `$${token}`);

export const colorSchema = z
  .string()
  .refine(
    (value) => HEX.test(value) || TOKEN_COLORS.includes(value),
    "Use #rrggbb or a language color like $accent.",
  );

export const fontRefSchema = z.union([z.enum(FONT_IDS), z.enum(FONT_TOKENS)]);
export type FontRef = z.infer<typeof fontRefSchema>;

const ID = /^[a-z0-9]{1,12}$/;

const common = {
  id: z.string().regex(ID),
  name: z.string().trim().max(40).default(""),
  x: z.number(),
  y: z.number(),
  w: z.number().min(1),
  h: z.number().min(1),
  hidden: z.boolean().default(false),
  opacity: z.number().min(0).max(1).default(1),
};

const textNodeSchema = z.object({
  ...common,
  type: z.literal("text"),
  text: z.string().max(500).default(""),
  bind: z.enum(BINDS).nullable().default(null),
  font: fontRefSchema.default("$body"),
  weight: z.number().int().min(100).max(900).default(700),
  // Font size in pixels of the main size.
  size: z.number().min(4).max(600),
  lineHeight: z.number().min(0.6).max(3).default(1.1),
  letterSpacing: z.number().min(-0.2).max(0.5).default(0),
  align: z.enum(["left", "center", "right"]).default("left"),
  color: colorSchema.default("$ink"),
  // Colors every line after the first, like a two-tone headline.
  line2Color: colorSchema.nullable().default(null),
  uppercase: z.boolean().default(false),
});

const shapeNodeSchema = z.object({
  ...common,
  type: z.literal("shape"),
  shape: z.enum(["rect", "ellipse"]).default("rect"),
  fill: colorSchema.nullable().default("$accent"),
  // Pixels, or "$radius" for the design language's corners.
  radius: z
    .union([z.number().min(0).max(2000), z.literal("$radius")])
    .default(0),
  stroke: colorSchema.nullable().default(null),
  strokeWidth: z.number().min(0).max(200).default(0),
  // Covers the whole canvas in every size, like a background panel.
  fit: z.boolean().default(false),
});

export const nodeSchema = z.discriminatedUnion("type", [
  textNodeSchema,
  shapeNodeSchema,
]);

export type DesignNode = z.output<typeof nodeSchema>;
export type TextNode = Extract<DesignNode, { type: "text" }>;
export type ShapeNode = Extract<DesignNode, { type: "shape" }>;

// Where an element sits in one size. Text size and hidden only when they differ.
export const frameSchema = z.object({
  x: z.number(),
  y: z.number(),
  w: z.number().min(1),
  h: z.number().min(1),
  size: z.number().min(2).max(600).optional(),
  hidden: z.boolean().optional(),
});

export type Frame = z.output<typeof frameSchema>;

export const designSpecSchema = z.object({
  name: z.string().trim().min(1).max(40),
  // The size people design in. The others are laid out from it.
  base: z.enum(FORMAT_IDS),
  background: colorSchema,
  // Back to front.
  nodes: z.array(nodeSchema).max(80),
  // Sizes someone adjusted by hand: every element's frame in that size.
  sizes: z
    .partialRecord(z.enum(FORMAT_IDS), z.record(z.string(), frameSchema))
    .default({}),
});

export type DesignSpec = z.output<typeof designSpecSchema>;

// What agents send: ids and most fields may be left out. normalizeSpec fills them in.
const inputNodeSchema = z.discriminatedUnion("type", [
  textNodeSchema.extend({ id: z.string().optional() }),
  shapeNodeSchema.extend({ id: z.string().optional() }),
]);

export const inputSpecSchema = designSpecSchema.extend({
  name: z.string().trim().max(40).default("Design"),
  base: z.enum(FORMAT_IDS).default("instagram-portrait"),
  background: colorSchema.default("$background"),
  nodes: z.array(inputNodeSchema).max(80),
});

export type SpecInput = z.input<typeof inputSpecSchema>;

export function newNodeId() {
  return Math.random().toString(36).slice(2, 10).padEnd(8, "0");
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function lower(color: string | null) {
  return color && HEX.test(color) ? color.toLowerCase() : color;
}

// Fills in ids, keeps elements near the canvas and drops frames of elements that do not exist.
export function normalizeSpec(input: SpecInput): DesignSpec {
  const parsed = inputSpecSchema.parse(input);
  const base = formatById(parsed.base);
  const span = Math.max(base.width, base.height);
  const seen = new Set<string>();
  const nodes = parsed.nodes.map((node) => {
    let id = node.id && ID.test(node.id) ? node.id : newNodeId();
    while (seen.has(id)) id = newNodeId();
    seen.add(id);
    const box = {
      id,
      x: clamp(node.x, -span, 2 * span),
      y: clamp(node.y, -span, 2 * span),
      w: clamp(node.w, 1, 3 * span),
      h: clamp(node.h, 1, 3 * span),
    };
    if (node.type === "text") {
      return {
        ...node,
        ...box,
        color: lower(node.color)!,
        line2Color: lower(node.line2Color),
      };
    }
    return {
      ...node,
      ...box,
      fill: lower(node.fill),
      stroke: lower(node.stroke),
    };
  });
  const ids = new Set(nodes.map((node) => node.id));
  const sizes: DesignSpec["sizes"] = {};
  for (const [formatId, frames] of Object.entries(parsed.sizes)) {
    if (formatId === parsed.base || !frames) continue;
    const kept = Object.fromEntries(
      Object.entries(frames).filter(([id]) => ids.has(id)),
    );
    if (Object.keys(kept).length > 0) sizes[formatId] = kept;
  }
  return designSpecSchema.parse({
    name: parsed.name || "Design",
    base: parsed.base,
    background: lower(parsed.background),
    nodes,
    sizes,
  });
}
