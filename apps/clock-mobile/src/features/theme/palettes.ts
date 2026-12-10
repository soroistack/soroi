// Rosé Pine palettes, as in Soroi Desktop (`crates/theme`). Dawn text colours are darkened until
// they reach 4.5:1 on the page. No borders on blocks: surface sits on canvas by tone, raised is a
// control, selected is a picked or focused control. The accent is iris.

const dawn = {
  canvas: "#faf4ed",
  surface: "#f2e9e1",
  raised: "#dfdad9",
  selected: "#fffaf3",
  pressed: "#f4ede8",
  fg: "#575279",
  fgMuted: "#797593",
  fgSubtle: "#9893a5",
  accent: "#765d99",
  accentInk: "#faf4ed",
  accentSoft: "#765d991f",
  del: "#a7576e",
  delSoft: "#b4637a2e",
  warn: "#9a6a1f",
  warnSoft: "#ea9d3429",
};

export type Colors = typeof dawn;

const pine: Colors = {
  canvas: "#191724",
  surface: "#1f1d2e",
  raised: "#26233a",
  selected: "#403d52",
  pressed: "#21202e",
  fg: "#e0def4",
  fgMuted: "#908caa",
  fgSubtle: "#6e6a86",
  accent: "#c4a7e7",
  accentInk: "#191724",
  accentSoft: "#c4a7e726",
  del: "#eb6f92",
  delSoft: "#eb6f922e",
  warn: "#f6c177",
  warnSoft: "#f6c17721",
};

const moon: Colors = {
  canvas: "#232136",
  surface: "#2a273f",
  raised: "#393552",
  selected: "#44415a",
  pressed: "#2a283e",
  fg: "#e0def4",
  fgMuted: "#908caa",
  fgSubtle: "#6e6a86",
  accent: "#c4a7e7",
  accentInk: "#232136",
  accentSoft: "#c4a7e726",
  del: "#eb6f92",
  delSoft: "#eb6f922e",
  warn: "#f6c177",
  warnSoft: "#f6c17721",
};

export const palettes = { dawn, pine, moon } as const;

export type PaletteName = keyof typeof palettes;

/** "system" follows the phone: Dawn when light, Rosé Pine when dark. */
export type ThemeChoice = "system" | PaletteName;

export const themeChoices: readonly (readonly [ThemeChoice, string])[] = [
  ["system", "System"],
  ["pine", "Rosé Pine"],
  ["moon", "Rosé Pine Moon"],
  ["dawn", "Rosé Pine Dawn"],
];

export function paletteFor(
  choice: ThemeChoice,
  scheme: "light" | "dark",
): PaletteName {
  if (choice !== "system") return choice;
  return scheme === "dark" ? "pine" : "dawn";
}
