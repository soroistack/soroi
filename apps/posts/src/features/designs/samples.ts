import type { CopyInput } from "~/features/copies/copy";
import type { DesignSpec, FontRef, SpecInput } from "~/features/designs/spec";
import { normalizeCopy } from "~/features/copies/copy";
import { normalizeSpec } from "~/features/designs/spec";

// Sample designs for the seed, the tests and the language preview. The app never forces these
// on anyone: a design is an open canvas, and these are just ordinary elements on one.
// All coordinates are for the 1080x1350 portrait size.

export interface Palette {
  background: string;
  surface: string;
  ink: string;
  muted: string;
  accent: string;
  accentInk: string;
}

export interface Fonts {
  headline: FontRef;
  body: FontRef;
}

// Uses the design language, so the design restyles with it.
export const LANGUAGE_PALETTE: Palette = {
  background: "$background",
  surface: "$surface",
  ink: "$ink",
  muted: "$muted",
  accent: "$accent",
  accentInk: "$accentInk",
};
export const LANGUAGE_FONTS: Fonts = { headline: "$headline", body: "$body" };

type Node = SpecInput["nodes"][number];

function text(
  props: Partial<Extract<Node, { type: "text" }>> & {
    x: number;
    y: number;
    w: number;
    size: number;
  },
): Node {
  return { type: "text", h: Math.round(props.size * 1.2), ...props };
}

function shape(
  props: Partial<Extract<Node, { type: "shape" }>> & {
    x: number;
    y: number;
    w: number;
    h: number;
  },
): Node {
  return { type: "shape", ...props };
}

// Fixed ids: the server and the browser render the same sample.
function design(name: string, background: string, nodes: Node[]): DesignSpec {
  return normalizeSpec({
    name,
    base: "instagram-portrait",
    background,
    nodes: nodes.map((node, index) => ({ ...node, id: `n${index + 1}` })),
  });
}

// A kicker, a two-tone headline, one big card, a closing line and the footer.
export function cardDesign(name: string, p: Palette, f: Fonts, footer = "") {
  return design(name, p.background, [
    text({
      name: "Kicker",
      bind: "kicker",
      x: 96,
      y: 84,
      w: 888,
      size: 32,
      weight: 500,
      font: f.body,
      color: p.muted,
    }),
    text({
      name: "Headline",
      bind: "headline",
      x: 90,
      y: 136,
      w: 920,
      h: 270,
      size: 136,
      weight: 700,
      lineHeight: 0.96,
      letterSpacing: -0.01,
      font: f.headline,
      color: p.ink,
      line2Color: p.accent,
    }),
    shape({
      name: "Card",
      x: 72,
      y: 468,
      w: 936,
      h: 580,
      fill: p.surface,
      radius: "$radius",
    }),
    text({
      name: "Card text",
      bind: "body",
      x: 120,
      y: 640,
      w: 840,
      h: 230,
      size: 64,
      weight: 700,
      lineHeight: 1.08,
      font: f.headline,
      color: p.ink,
    }),
    text({
      name: "Closing line",
      bind: "cta",
      x: 96,
      y: 1100,
      w: 888,
      size: 44,
      weight: 700,
      font: f.headline,
      color: p.ink,
    }),
    text({
      name: "Footer",
      bind: "footer",
      text: footer,
      x: 96,
      y: 1172,
      w: 888,
      h: 90,
      size: 32,
      weight: 500,
      lineHeight: 1.4,
      font: f.body,
      color: p.muted,
    }),
  ]);
}

// The card holds three numbered points.
export function pointsDesign(name: string, p: Palette, f: Fonts, footer = "") {
  const rows = [0, 1, 2].flatMap((i): Node[] => {
    const top = 468 + i * 193;
    const n = i + 1;
    return [
      text({
        name: `Number ${n}`,
        text: `0${n}`,
        x: 112,
        y: top + 48,
        w: 130,
        size: 96,
        weight: 700,
        lineHeight: 1,
        font: f.headline,
        color: p.accent,
      }),
      text({
        name: `Point ${n}`,
        bind: `point${n}` as "point1",
        x: 260,
        y: top + 46,
        w: 700,
        size: 52,
        weight: 700,
        lineHeight: 1,
        font: f.headline,
        color: p.ink,
      }),
      text({
        name: `Point ${n} text`,
        bind: `point${n}Text` as "point1Text",
        x: 260,
        y: top + 110,
        w: 700,
        size: 28,
        weight: 500,
        lineHeight: 1.35,
        font: f.body,
        color: p.muted,
      }),
      ...(i < 2
        ? [
            shape({
              name: `Line ${n}`,
              x: 120,
              y: top + 192,
              w: 840,
              h: 2,
              fill: p.muted,
              opacity: 0.25,
            }),
          ]
        : []),
    ];
  });
  return design(name, p.background, [
    text({
      name: "Kicker",
      bind: "kicker",
      x: 96,
      y: 84,
      w: 888,
      size: 32,
      weight: 500,
      font: f.body,
      color: p.muted,
    }),
    text({
      name: "Headline",
      bind: "headline",
      x: 90,
      y: 136,
      w: 920,
      h: 270,
      size: 136,
      weight: 700,
      lineHeight: 0.96,
      letterSpacing: -0.01,
      font: f.headline,
      color: p.ink,
      line2Color: p.accent,
    }),
    shape({
      name: "Card",
      x: 72,
      y: 468,
      w: 936,
      h: 580,
      fill: p.surface,
      radius: "$radius",
    }),
    ...rows,
    text({
      name: "Closing line",
      bind: "cta",
      x: 96,
      y: 1100,
      w: 888,
      size: 44,
      weight: 700,
      font: f.headline,
      color: p.ink,
    }),
    text({
      name: "Footer",
      bind: "footer",
      text: footer,
      x: 96,
      y: 1172,
      w: 888,
      h: 90,
      size: 32,
      weight: 500,
      lineHeight: 1.4,
      font: f.body,
      color: p.muted,
    }),
  ]);
}

// A huge headline, a circle in the corner, body and button at the bottom.
export function posterDesign(
  name: string,
  p: Palette,
  f: Fonts,
  uppercase = true,
) {
  return design(name, p.background, [
    shape({
      name: "Circle",
      shape: "ellipse",
      x: 560,
      y: 860,
      w: 720,
      h: 720,
      fill: p.accent,
    }),
    text({
      name: "Brand",
      bind: "kicker",
      x: 80,
      y: 80,
      w: 900,
      size: 30,
      weight: 700,
      uppercase: true,
      letterSpacing: 0.1,
      font: f.body,
      color: p.ink,
      opacity: 0.8,
    }),
    text({
      name: "Headline",
      bind: "headline",
      x: 76,
      y: 150,
      w: 920,
      h: 480,
      size: 150,
      weight: 800,
      lineHeight: 0.95,
      uppercase,
      font: f.headline,
      color: p.ink,
    }),
    text({
      name: "Body",
      bind: "body",
      x: 80,
      y: 980,
      w: 460,
      h: 140,
      size: 36,
      weight: 500,
      lineHeight: 1.35,
      font: f.body,
      color: p.ink,
      opacity: 0.86,
    }),
    shape({
      name: "Button",
      x: 80,
      y: 1180,
      w: 380,
      h: 88,
      fill: p.accent,
      radius: 44,
    }),
    text({
      name: "Button text",
      bind: "cta",
      x: 80,
      y: 1205,
      w: 380,
      size: 34,
      weight: 700,
      align: "center",
      font: f.body,
      color: p.accentInk,
    }),
  ]);
}

// Calm and centered, inside a thin frame.
export function frameDesign(name: string, p: Palette, f: Fonts) {
  return design(name, p.background, [
    shape({
      name: "Frame",
      x: 40,
      y: 40,
      w: 1000,
      h: 1270,
      fill: null,
      stroke: p.ink,
      strokeWidth: 4,
      opacity: 0.35,
    }),
    text({
      name: "Kicker",
      bind: "kicker",
      x: 140,
      y: 120,
      w: 800,
      size: 28,
      weight: 700,
      uppercase: true,
      letterSpacing: 0.12,
      align: "center",
      font: f.body,
      color: p.ink,
    }),
    text({
      name: "Headline",
      bind: "headline",
      x: 110,
      y: 420,
      w: 860,
      h: 260,
      size: 110,
      weight: 600,
      lineHeight: 1.06,
      align: "center",
      font: f.headline,
      color: p.ink,
    }),
    text({
      name: "Body",
      bind: "body",
      x: 190,
      y: 760,
      w: 700,
      h: 100,
      size: 36,
      weight: 500,
      lineHeight: 1.35,
      align: "center",
      font: f.body,
      color: p.ink,
      opacity: 0.86,
    }),
    shape({ name: "Button", x: 380, y: 960, w: 320, h: 80, fill: p.accent }),
    text({
      name: "Button text",
      bind: "cta",
      x: 380,
      y: 983,
      w: 320,
      size: 30,
      weight: 700,
      align: "center",
      font: f.body,
      color: p.accentInk,
    }),
  ]);
}

// A color panel on top, the words below.
export function splitDesign(name: string, p: Palette, f: Fonts) {
  return design(name, p.background, [
    shape({ name: "Panel", x: 0, y: 0, w: 1080, h: 540, fill: p.accent }),
    shape({
      name: "Circle",
      shape: "ellipse",
      x: 720,
      y: -220,
      w: 600,
      h: 600,
      fill: p.background,
      opacity: 0.9,
    }),
    text({
      name: "Kicker",
      bind: "kicker",
      x: 80,
      y: 80,
      w: 600,
      size: 30,
      weight: 700,
      uppercase: true,
      letterSpacing: 0.1,
      font: f.body,
      color: p.accentInk,
    }),
    text({
      name: "Headline",
      bind: "headline",
      x: 80,
      y: 620,
      w: 920,
      h: 240,
      size: 110,
      weight: 750,
      lineHeight: 1,
      font: f.headline,
      color: p.ink,
    }),
    text({
      name: "Body",
      bind: "body",
      x: 80,
      y: 900,
      w: 820,
      h: 100,
      size: 36,
      weight: 500,
      lineHeight: 1.35,
      font: f.body,
      color: p.ink,
      opacity: 0.86,
    }),
    shape({
      name: "Button",
      x: 80,
      y: 1100,
      w: 380,
      h: 88,
      fill: p.accent,
      radius: 44,
    }),
    text({
      name: "Button text",
      bind: "cta",
      x: 80,
      y: 1125,
      w: 380,
      size: 34,
      weight: 700,
      align: "center",
      font: f.body,
      color: p.accentInk,
    }),
  ]);
}

const PALETTES: (Palette & { name: string })[] = [
  {
    name: "Ink and lime",
    background: "#111412",
    surface: "#1d221e",
    ink: "#f4f1ea",
    muted: "#a9ad9f",
    accent: "#d7ff3f",
    accentInk: "#111412",
  },
  {
    name: "Cream and tomato",
    background: "#f3ede2",
    surface: "#fffaf2",
    ink: "#1d1a16",
    muted: "#6b6258",
    accent: "#e8462e",
    accentInk: "#fff7ee",
  },
  {
    name: "Mint and teal",
    background: "#dff1ec",
    surface: "#f4fbf9",
    ink: "#083b3a",
    muted: "#3f6664",
    accent: "#0a7d71",
    accentInk: "#ffffff",
  },
  {
    name: "Signal yellow",
    background: "#ffd23f",
    surface: "#fff1b8",
    ink: "#1a1a1a",
    muted: "#5a4b12",
    accent: "#1a1a1a",
    accentInk: "#ffd23f",
  },
];

interface Brief {
  title: string;
  brand: string;
  brief: string;
}

function sentences(brief: Brief) {
  return brief.brief
    .split(/(?<=[.!?])\s+|\n+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 12);
}

function makeCopies(brief: Brief): CopyInput[] {
  const name = brief.brand || brief.title;
  const lines = sentences(brief);
  const body = (i: number) =>
    lines[i % Math.max(lines.length, 1)] ??
    `${name}, made for people with better things to do.`;
  return [
    { headline: brief.title, cta: "Learn more" },
    { headline: `Meet ${name}`, cta: "Try it free" },
    { headline: "Less busywork.\nMore done.", cta: "See how" },
    { headline: `Why teams switch to ${name}`, cta: "Find out" },
  ].map((template, i) =>
    normalizeCopy({ ...template, kicker: name, body: body(i) }),
  );
}

// Four different designs and four copies, for tests and quick demos.
export function sampleRound(brief: Brief) {
  const fonts: Fonts = { headline: "bricolage", body: "instrument" };
  const designs = [
    posterDesign(PALETTES[0]!.name, PALETTES[0]!, {
      headline: "archivo",
      body: "instrument",
    }),
    frameDesign(PALETTES[1]!.name, PALETTES[1]!, {
      headline: "fraunces",
      body: "instrument",
    }),
    splitDesign(PALETTES[2]!.name, PALETTES[2]!, fonts),
    cardDesign(PALETTES[3]!.name, PALETTES[3]!, fonts),
  ];
  return { designs, copies: makeCopies(brief) };
}
