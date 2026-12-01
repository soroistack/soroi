import { z } from "zod/v4";
import { adjustSchema, cleanAdjust } from "~/features/designs/adjust";
import { contrast, readableOn } from "~/features/designs/contrast";

// A design is a small spec, not pixels. One spec renders at every export size.

export const FONTS = {
  bricolage: {
    label: "Bricolage",
    family: '"Bricolage Grotesque Variable"',
    weight: 750,
  },
  fraunces: { label: "Fraunces", family: '"Fraunces Variable"', weight: 650 },
  "space-grotesk": {
    label: "Space Grotesk",
    family: '"Space Grotesk Variable"',
    weight: 700,
  },
  archivo: { label: "Archivo", family: '"Archivo Variable"', weight: 850 },
  "dm-serif": { label: "DM Serif", family: '"DM Serif Display"', weight: 400 },
  unbounded: {
    label: "Unbounded",
    family: '"Unbounded Variable"',
    weight: 650,
  },
  "sofia-condensed": {
    label: "Sofia Condensed",
    family: '"Sofia Sans Semi Condensed Variable"',
    weight: 700,
  },
} as const;

// Fonts for body text, kickers and buttons. A design language picks one.
export const BODY_FONTS = {
  instrument: {
    label: "Instrument Sans",
    family: '"Instrument Sans Variable"',
  },
  geist: { label: "Geist", family: '"Geist Variable"' },
} as const;

export type BodyFontId = keyof typeof BODY_FONTS;
export const BODY_FONT_IDS = Object.keys(BODY_FONTS) as [
  BodyFontId,
  ...BodyFontId[],
];

export const FONT_IDS = Object.keys(FONTS) as [
  keyof typeof FONTS,
  ...(keyof typeof FONTS)[],
];
export const LAYOUTS = ["stack", "split", "frame", "poster", "card"] as const;
export const DECORS = ["none", "circle", "stripes", "grid", "corner"] as const;
export const SIZES = ["m", "l", "xl"] as const;

export type FontId = keyof typeof FONTS;

const HEX = /^#[0-9a-f]{6}$/i;
const hex = z.string().regex(HEX, "Use a #rrggbb color.");

export const designSpecSchema = z.object({
  name: z.string().trim().min(1).max(40),
  layout: z.enum(LAYOUTS),
  font: z.enum(FONT_IDS),
  align: z.enum(["left", "center"]),
  size: z.enum(SIZES),
  uppercase: z.boolean(),
  decor: z.enum(DECORS),
  background: hex,
  // A second color makes the background a gradient.
  background2: hex.nullable(),
  ink: hex,
  accent: hex,
  accentInk: hex,
  // Hand edits per block, for all sizes or one size.
  adjust: adjustSchema.optional(),
});

export type DesignSpec = z.infer<typeof designSpecSchema>;

// The shape the model fills. Colors are plain strings here: normalizeSpec repairs bad values.
export const looseSpecSchema = z.object({
  name: z
    .string()
    .describe("Two to four words that name the idea, e.g. 'Lime poster'."),
  layout: z.enum(LAYOUTS),
  font: z.enum(FONT_IDS),
  align: z.enum(["left", "center"]),
  size: z
    .enum(SIZES)
    .describe("Headline size. xl only for headlines of up to 4 words."),
  uppercase: z.boolean(),
  decor: z.enum(DECORS),
  background: z.string().describe("#rrggbb"),
  background2: z
    .string()
    .nullable()
    .describe("#rrggbb for a gradient, or null for a flat color"),
  ink: z.string().describe("#rrggbb text color, readable on the background"),
  accent: z.string().describe("#rrggbb button and decor color"),
  accentInk: z.string().describe("#rrggbb text color on the accent"),
  adjust: adjustSchema
    .optional()
    .describe(
      'Optional hand edits per block: { "all" | format id: { kicker | headline | body | cta | card | decor: { x, y, scale, hidden } } }. x and y in % of the shorter side.',
    ),
});

export type LooseSpec = z.infer<typeof looseSpecSchema>;

function color(value: string | null | undefined, fallback: string) {
  const text = value?.trim() ?? "";
  if (HEX.test(text)) return text.toLowerCase();
  // Expands #abc to #aabbcc.
  if (/^#[0-9a-f]{3}$/i.test(text)) {
    return `#${text
      .slice(1)
      .split("")
      .map((c) => c + c)
      .join("")}`.toLowerCase();
  }
  return fallback;
}

// Repairs colors and keeps both text colors readable, whatever the model or an agent sent.
export function normalizeSpec(input: LooseSpec): DesignSpec {
  const background = color(input.background, "#101418");
  let background2 = input.background2
    ? color(input.background2, background)
    : null;
  if (background2 === background) background2 = null;
  let ink = readableOn(color(input.ink, "#ffffff"), [
    background,
    background2 ?? background,
  ]);
  // No text color reads on both ends of a very wide gradient. The background turns flat.
  if (background2 && contrast(ink, background2) < 3) {
    background2 = null;
    ink = readableOn(ink, [background]);
  }
  const accent = color(input.accent, "#e8ff5a");
  const adjust = cleanAdjust(input.adjust);
  return {
    name: input.name.trim().slice(0, 40) || "Untitled",
    layout: input.layout,
    font: input.font,
    align: input.align,
    size: input.size,
    uppercase: input.uppercase,
    decor: input.decor,
    background,
    background2,
    ink,
    accent,
    accentInk: readableOn(color(input.accentInk, "#000000"), [accent]),
    ...(adjust ? { adjust } : {}),
  };
}
