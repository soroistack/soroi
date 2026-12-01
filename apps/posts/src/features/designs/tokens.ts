import type { ColorToken, FontRef } from "~/features/designs/spec";
import type { Language, LanguageColors } from "~/features/languages/language";
import { FONTS } from "~/features/designs/spec";

// Colors and fonts a design uses when it has no design language.
export const DEFAULT_COLORS: LanguageColors = {
  background: "#f3efe8",
  surface: "#fbfaf8",
  ink: "#1a1816",
  muted: "#5b544d",
  accent: "#e8462e",
  accentInk: "#ffffff",
};
export const DEFAULT_RADIUS = 24;

export function resolveColor(
  color: string | null,
  language: Language | null,
): string | null {
  if (!color) return null;
  if (!color.startsWith("$")) return color;
  const token = color.slice(1) as ColorToken;
  return (language?.colors ?? DEFAULT_COLORS)[token] ?? null;
}

export function resolveFont(font: FontRef, language: Language | null) {
  if (font === "$headline")
    return FONTS[language?.headlineFont ?? "bricolage"].family;
  if (font === "$body") return FONTS[language?.bodyFont ?? "instrument"].family;
  return FONTS[font].family;
}

export function resolveRadius(
  radius: number | "$radius",
  language: Language | null,
) {
  return radius === "$radius" ? (language?.radius ?? DEFAULT_RADIUS) : radius;
}
