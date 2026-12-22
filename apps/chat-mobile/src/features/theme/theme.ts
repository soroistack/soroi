import type { TextStyle } from "react-native";
import { Platform, useColorScheme } from "react-native";
import { Easing } from "react-native-reanimated";

// The Soroi Desktop palettes: Rosé Pine Dawn when the phone is light, Rosé Pine when it is dark.
// Text colours on the light page are darkened until they reach 4.5:1, as the desktop `readable` does.
// del marks a destructive action or an error.
// No borders on blocks: surface sits on canvas by tone, raised is a control, selected is a picked or focused control.

const light = {
  canvas: "#faf4ed",
  surface: "#f2e9e1",
  raised: "#dfdad9",
  selected: "#fffaf3",
  pressed: "#f4ede8",
  line: "#dfdad9",
  lineStrong: "#cecacd",
  fg: "#575279",
  fgMuted: "#797593",
  fgSubtle: "#9893a5",
  accent: "#286983",
  accentInk: "#faf4ed",
  accentSoft: "#2869831f",
  del: "#a7576e",
  delSoft: "#b4637a2e",
};

type Colors = typeof light;

const dark: Colors = {
  canvas: "#191724",
  surface: "#1f1d2e",
  raised: "#26233a",
  selected: "#403d52",
  pressed: "#21202e",
  line: "#403d52",
  lineStrong: "#524f67",
  fg: "#e0def4",
  fgMuted: "#908caa",
  fgSubtle: "#6e6a86",
  accent: "#9ccfd8",
  accentInk: "#191724",
  accentSoft: "#9ccfd826",
  del: "#eb6f92",
  delSoft: "#eb6f922e",
};

export function useColors(): Colors {
  return useColorScheme() === "dark" ? dark : light;
}

export function useIsDark() {
  return useColorScheme() === "dark";
}

// The keys of useFonts in the root layout. Geist and Geist Mono, as in Soroi Desktop.
export const fonts = {
  body: "Geist-Regular",
  medium: "Geist-Medium",
  semibold: "Geist-SemiBold",
  mono: "GeistMono-Regular",
  monoMedium: "GeistMono-Medium",
};

export const radius = { panel: 12, control: 8, chip: 6 };

export const easeOut = Easing.bezier(0.23, 1, 0.32, 1);

// Geist comes without an italic here. Android and the web slant it; iOS cannot, so its own font steps in.
export const italic: TextStyle = Platform.select({
  ios: { fontFamily: "System", fontStyle: "italic" },
  default: { fontStyle: "italic" },
});
