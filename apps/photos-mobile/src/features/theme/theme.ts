import { useColorScheme } from "react-native";
import { Easing } from "react-native-reanimated";

// The Soroi Desktop palettes: Rosé Pine Dawn when the phone is light, Rosé Pine when it is dark.
// Text colours on the light page are darkened until they reach 4.5:1, as the desktop `readable` does.
// No borders on blocks: surface sits on canvas by tone, raised is a control, selected is a picked or focused control.

const light = {
  canvas: "#faf4ed",
  surface: "#f2e9e1",
  raised: "#dfdad9",
  selected: "#fffaf3",
  pressed: "#f4ede8",
  line: "#dfdad9",
  fg: "#575279",
  fgMuted: "#797593",
  fgSubtle: "#9893a5",
  accent: "#286983",
  accentInk: "#faf4ed",
  accentSoft: "#2869831f",
  del: "#a7576e",
  delSoft: "#b4637a2e",
  love: "#b4637a",
  gold: "#ea9d34",
  scrim: "#5752794d",
};

export type Colors = typeof light;

const dark: Colors = {
  canvas: "#191724",
  surface: "#1f1d2e",
  raised: "#26233a",
  selected: "#403d52",
  pressed: "#21202e",
  line: "#403d52",
  fg: "#e0def4",
  fgMuted: "#908caa",
  fgSubtle: "#6e6a86",
  accent: "#9ccfd8",
  accentInk: "#191724",
  accentSoft: "#9ccfd826",
  del: "#eb6f92",
  delSoft: "#eb6f922e",
  love: "#eb6f92",
  gold: "#f6c177",
  scrim: "#0000008c",
};

export function useColors(): Colors {
  return useColorScheme() === "dark" ? dark : light;
}

export function useIsDark() {
  return useColorScheme() === "dark";
}

// The viewer is dark in both themes, so photos keep their own colours.
export const viewer = {
  canvas: "#0f0e17",
  fg: "#e0def4",
  fgMuted: "#908caa",
  bar: "#191724cc",
};

// The keys of useFonts in the root layout. Geist and Geist Mono, as in Soroi Desktop.
export const fonts = {
  body: "Geist-Regular",
  medium: "Geist-Medium",
  semibold: "Geist-SemiBold",
  mono: "GeistMono-Regular",
  monoMedium: "GeistMono-Medium",
};

export const radius = { panel: 12, control: 8, chip: 6, tile: 2 };

export const easeOut = Easing.bezier(0.23, 1, 0.32, 1);
