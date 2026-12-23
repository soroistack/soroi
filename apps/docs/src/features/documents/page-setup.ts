// Paper sizes, margins and fonts. The editor, print and the .docx export use the same numbers,
// so a document breaks into pages at the same places everywhere.

export const PAGE_SIZES = ["a4", "letter"] as const;
export type PageSize = (typeof PAGE_SIZES)[number];

export const pageSizes: Record<
  PageSize,
  { label: string; widthMm: number; heightMm: number }
> = {
  a4: { label: "A4", widthMm: 210, heightMm: 297 },
  letter: { label: "Letter", widthMm: 215.9, heightMm: 279.4 },
};

// One inch on every side, like Word and Google Docs.
export const MARGIN_MM = 25.4;

// CSS pixels per millimetre (96 dpi).
export const PX_PER_MM = 96 / 25.4;

// The grey gap between two pages on screen.
export const PAGE_GAP_PX = 24;

export function pagePx(size: PageSize) {
  const { widthMm, heightMm } = pageSizes[size];
  return {
    width: Math.round(widthMm * PX_PER_MM),
    height: Math.round(heightMm * PX_PER_MM),
    margin: Math.round(MARGIN_MM * PX_PER_MM),
  };
}

// The fonts people can pick. `css` adds fallbacks that look alike on Linux, where the
// Microsoft fonts are often missing. The .docx export writes `name`.
export const FONTS = [
  {
    name: "Arial",
    css: 'Arial, "Liberation Sans", Arimo, Helvetica, sans-serif',
  },
  { name: "Calibri", css: 'Calibri, Carlito, "Liberation Sans", sans-serif' },
  { name: "Georgia", css: 'Georgia, "Gelasio", "DejaVu Serif", serif' },
  {
    name: "Times New Roman",
    css: '"Times New Roman", "Liberation Serif", Tinos, Times, serif',
  },
  { name: "Verdana", css: 'Verdana, "DejaVu Sans", sans-serif' },
  {
    name: "Courier New",
    css: '"Courier New", "Liberation Mono", Cousine, monospace',
  },
] as const;

export const DEFAULT_FONT = FONTS[0];

// Text size in points. Body text is 11 pt, like Google Docs.
export const FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48];
export const DEFAULT_FONT_SIZE = 11;

/** The font of a CSS font-family value, by its first name. */
export function fontOf(css: unknown) {
  if (typeof css !== "string") return null;
  const first = css
    .split(",")[0]!
    .trim()
    .replace(/^["']|["']$/g, "");
  return FONTS.find((font) => font.name === first) ?? null;
}

/** Points from a CSS size like "12pt" or "16px". */
export function pointsOf(size: unknown) {
  if (typeof size !== "string") return null;
  const match = /^([\d.]+)(pt|px)$/.exec(size.trim());
  if (!match) return null;
  const value = Number(match[1]);
  return match[2] === "px" ? Math.round(value * 0.75 * 2) / 2 : value;
}
