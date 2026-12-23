import { useColorScheme } from "react-native";

// The Soroi tokens from @soroi/ui theme.css and the Map accent, as hex: React Native has no oklch.

const light = {
  canvas: "#f3f2ee",
  surface: "#ffffff",
  raised: "#eceef2",
  line: "#2e3b501f",
  lineStrong: "#2e3b503d",
  fg: "#121a2b",
  fgMuted: "#4b5666",
  fgSubtle: "#76818f",
  accent: "#2f7bf6",
  accentInk: "#f4f8ff",
  accentSoft: "#2f7bf61a",
  danger: "#d93a3f",
  drive: "#14794d",
  driveDark: "#0e5a39",
  scrim: "#0e162459",
};

export type Colors = typeof light;

const dark: Colors = {
  canvas: "#14171d",
  surface: "#1b1f27",
  raised: "#252a34",
  line: "#aec8dc1c",
  lineStrong: "#aec8dc38",
  fg: "#e7edf5",
  fgMuted: "#9cabbd",
  fgSubtle: "#687686",
  accent: "#7aa7ff",
  accentInk: "#0a1a38",
  accentSoft: "#7aa7ff1f",
  danger: "#ff6467",
  drive: "#17845a",
  driveDark: "#0d5b3c",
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
};
