import type { CopyInput } from "~/features/copies/copy";
import type { DesignSpec } from "~/features/designs/spec";
import { normalizeCopy } from "~/features/copies/copy";
import { normalizeSpec } from "~/features/designs/spec";

// Sample designs and copies for the seed and the tests. The app itself never makes designs:
// the team's AI agent does, over MCP.

interface Brief {
  title: string;
  brand: string;
  brief: string;
}

type Palette = Pick<
  DesignSpec,
  "background" | "background2" | "ink" | "accent" | "accentInk"
> & {
  name: string;
  dark: boolean;
};

const PALETTES: Palette[] = [
  {
    name: "Ink and lime",
    dark: true,
    background: "#111412",
    background2: null,
    ink: "#f4f1ea",
    accent: "#d7ff3f",
    accentInk: "#111412",
  },
  {
    name: "Cream and tomato",
    dark: false,
    background: "#f3ede2",
    background2: null,
    ink: "#1d1a16",
    accent: "#e8462e",
    accentInk: "#fff7ee",
  },
  {
    name: "Forest",
    dark: true,
    background: "#0f3d2e",
    background2: "#14553f",
    ink: "#eaf5ec",
    accent: "#f2c14e",
    accentInk: "#0f3d2e",
  },
  {
    name: "Paper and orange",
    dark: false,
    background: "#e7eef3",
    background2: null,
    ink: "#0d2236",
    accent: "#ff6a3d",
    accentInk: "#ffffff",
  },
  {
    name: "Plum night",
    dark: true,
    background: "#2a1530",
    background2: "#4a1f45",
    ink: "#fbe9f1",
    accent: "#ff8fb1",
    accentInk: "#2a1530",
  },
  {
    name: "Sand and navy",
    dark: false,
    background: "#efe3cf",
    background2: null,
    ink: "#18233b",
    accent: "#18233b",
    accentInk: "#efe3cf",
  },
  {
    name: "Signal yellow",
    dark: false,
    background: "#ffd23f",
    background2: null,
    ink: "#1a1a1a",
    accent: "#1a1a1a",
    accentInk: "#ffd23f",
  },
  {
    name: "Mint and teal",
    dark: false,
    background: "#dff1ec",
    background2: null,
    ink: "#083b3a",
    accent: "#0a7d71",
    accentInk: "#ffffff",
  },
];

const DIRECTIONS: Omit<DesignSpec, keyof Palette | "name">[] = [
  {
    layout: "poster",
    font: "archivo",
    align: "left",
    size: "xl",
    uppercase: true,
    decor: "stripes",
  },
  {
    layout: "frame",
    font: "fraunces",
    align: "center",
    size: "l",
    uppercase: false,
    decor: "none",
  },
  {
    layout: "split",
    font: "bricolage",
    align: "left",
    size: "l",
    uppercase: false,
    decor: "circle",
  },
  {
    layout: "stack",
    font: "space-grotesk",
    align: "left",
    size: "l",
    uppercase: false,
    decor: "grid",
  },
  {
    layout: "stack",
    font: "dm-serif",
    align: "center",
    size: "l",
    uppercase: false,
    decor: "corner",
  },
  {
    layout: "poster",
    font: "unbounded",
    align: "left",
    size: "l",
    uppercase: false,
    decor: "circle",
  },
];

function hash(text: string) {
  let h = 2166136261;
  for (const char of text) h = Math.imul(h ^ char.charCodeAt(0), 16777619);
  return h >>> 0;
}

function pick<T>(list: T[], n: number) {
  return list[n % list.length]!;
}

function spec(
  palette: Palette,
  direction: (typeof DIRECTIONS)[number],
  name?: string,
) {
  const { name: paletteName, dark: _dark, ...colors } = palette;
  return normalizeSpec({ ...direction, ...colors, name: name ?? paletteName });
}

function sentences(brief: Brief) {
  return brief.brief
    .split(/(?<=[.!?])\s+|\n+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 12);
}

function makeCopies(brief: Brief, offset: number, count: number): CopyInput[] {
  const name = brief.brand || brief.title;
  const lines = sentences(brief);
  const body = (i: number) =>
    lines[i % Math.max(lines.length, 1)] ??
    `${name}. Made for people who have better things to do.`;
  const templates = [
    { headline: brief.title, cta: "Learn more" },
    { headline: `Meet ${name}`, cta: "Try it free" },
    { headline: "Less busywork. More done.", cta: "See how" },
    { headline: `Why teams switch to ${name}`, cta: "Find out" },
    { headline: "Start today, see it work tomorrow", cta: "Get started" },
    { headline: `${name}, without the fuss`, cta: "Take a look" },
  ];
  return Array.from({ length: count }, (_, i) => {
    const template = pick(templates, offset + i);
    return normalizeCopy({ ...template, body: body(offset + i) });
  });
}

export function sampleRound(brief: Brief) {
  const seed = hash(`${brief.title}|${brief.brief}`);
  const designs = Array.from({ length: 4 }, (_, i) =>
    spec(pick(PALETTES, seed + i * 3), pick(DIRECTIONS, seed + i)),
  );
  return { designs, copies: makeCopies(brief, seed % 6, 4) };
}

// Three bolder takes on a design, in other palettes.
export function sampleVariants(base: DesignSpec) {
  const palettes = PALETTES.filter(
    (palette) => palette.background !== base.background,
  );
  return Array.from({ length: 3 }, (_, i) => {
    const { name: _name, dark: _dark, ...colors } = pick(palettes, i * 2);
    return normalizeSpec({
      ...base,
      ...colors,
      name: `${base.name} ${i + 2}`,
      size: "xl",
      uppercase: i !== 1,
      layout: i === 2 ? "poster" : base.layout,
    });
  });
}
