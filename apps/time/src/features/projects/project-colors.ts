// Project colours. The database keeps the id; the swatch reads on light and dark backgrounds.
export const PROJECT_COLORS = {
  teal: "oklch(0.68 0.11 205)",
  blue: "oklch(0.62 0.15 255)",
  violet: "oklch(0.6 0.16 295)",
  pink: "oklch(0.65 0.17 350)",
  red: "oklch(0.62 0.18 25)",
  orange: "oklch(0.7 0.15 60)",
  yellow: "oklch(0.78 0.14 90)",
  green: "oklch(0.66 0.14 145)",
  slate: "oklch(0.6 0.03 255)",
} as const;

export type ProjectColor = keyof typeof PROJECT_COLORS;

export const PROJECT_COLOR_IDS = Object.keys(PROJECT_COLORS) as ProjectColor[];

export function projectColor(id: string | null | undefined) {
  return PROJECT_COLORS[(id ?? "") as ProjectColor] ?? "var(--color-fg-subtle)";
}
