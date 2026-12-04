import { useColorScheme } from "react-native";
import { Easing } from "react-native-reanimated";

// The Soroi tokens from @soroi/ui theme.css and the Split accent, as hex: React Native has no oklch.
// add and del are the balance colours: green for money owed to someone, red for money they owe.

const light = {
  canvas: "#f2f8fc",
  surface: "#ffffff",
  raised: "#e9eff6",
  line: "#2e3b501f",
  lineStrong: "#2e3b503d",
  fg: "#121a2b",
  fgMuted: "#4b5666",
  fgSubtle: "#76818f",
  accent: "#007a87",
  accentInk: "#eafdff",
  accentSoft: "#007a871a",
  add: "#137738",
  addSoft: "#1377381f",
  del: "#c22826",
  delSoft: "#c228261a",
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
  accent: "#44d4e2",
  accentInk: "#001b1f",
  accentSoft: "#44d4e21f",
  add: "#75df8f",
  addSoft: "#75df8f1f",
  del: "#ff7a73",
  delSoft: "#ff7a731f",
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
  medium: "InstrumentSans_500Medium",
  semibold: "InstrumentSans_600SemiBold",
  display: "Unbounded_500Medium",
};

export const radius = { panel: 16, control: 10, chip: 6 };

// Strong ease-out for things that enter or answer a touch, as in the web apps.
export const easeOut = Easing.bezier(0.23, 1, 0.32, 1);
