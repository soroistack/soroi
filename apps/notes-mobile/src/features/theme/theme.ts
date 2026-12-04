import { useColorScheme } from "react-native";
import { Easing } from "react-native-reanimated";

// The Soroi tokens from @soroi/ui theme.css and the Notes accent, as hex: React Native has no oklch.

const light = {
  canvas: "#f2f8fc",
  surface: "#ffffff",
  raised: "#e9eff6",
  line: "#2e3b501f",
  lineStrong: "#2e3b503d",
  fg: "#121a2b",
  fgMuted: "#4b5666",
  fgSubtle: "#76818f",
  accent: "#1e7546",
  accentInk: "#f3fbf5",
  accentSoft: "#1e75461a",
  danger: "#cc2827",
  scrim: "#0e162459",
};

export type Colors = typeof light;

const dark: Colors = {
  canvas: "#040915",
  surface: "#0a1120",
  raised: "#151e2f",
  line: "#aec8dc1c",
  lineStrong: "#aec8dc38",
  fg: "#e7f0f5",
  fgMuted: "#9cadbd",
  fgSubtle: "#687686",
  accent: "#81d39f",
  accentInk: "#001d0e",
  accentSoft: "#81d39f1f",
  danger: "#ff5251",
  scrim: "#00010899",
};

export function useColors() {
  return useColorScheme() === "dark" ? dark : light;
}

export function useIsDark() {
  return useColorScheme() === "dark";
}

export const fonts = {
  body: "InstrumentSans_400Regular",
  bodyItalic: "InstrumentSans_400Regular_Italic",
  medium: "InstrumentSans_500Medium",
  semibold: "InstrumentSans_600SemiBold",
  display: "Unbounded_500Medium",
  mono: "JetBrainsMono_400Regular",
};

export const radius = { panel: 16, control: 10, chip: 6 };

// Strong ease-out for things that enter or answer a touch, as in the web apps.
export const easeOut = Easing.bezier(0.23, 1, 0.32, 1);
