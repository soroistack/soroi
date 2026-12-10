import type { Colors, ThemeChoice } from "~/features/theme/palettes";
import { useEffect, useSyncExternalStore } from "react";
import Storage from "expo-sqlite/kv-store";
import { useColorScheme } from "react-native";
import { Easing } from "react-native-reanimated";
import { setRingTheme } from "~/features/alarms/native";
import { paletteFor, palettes, themeChoices } from "~/features/theme/palettes";

const KEY = "theme";
const listeners = new Set<() => void>();

function readChoice(): ThemeChoice {
  const saved = Storage.getItemSync(KEY);
  return themeChoices.some(([key]) => key === saved)
    ? (saved as ThemeChoice)
    : "system";
}

let choice = readChoice();

export function setThemeChoice(next: ThemeChoice) {
  choice = next;
  Storage.setItemSync(KEY, next);
  for (const listener of listeners) listener();
}

export function useThemeChoice(): ThemeChoice {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => choice,
  );
}

function usePaletteName() {
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  return paletteFor(useThemeChoice(), scheme);
}

export function useColors(): Colors {
  return palettes[usePaletteName()];
}

export function useIsDark() {
  return usePaletteName() !== "dawn";
}

/** The native ringing screen on Android has no React, so it gets the colours of the picked theme. */
export function useSyncRingTheme() {
  const colors = useColors();
  useEffect(() => {
    setRingTheme({
      canvas: colors.canvas,
      fg: colors.fg,
      fgMuted: colors.fgMuted,
      raised: colors.raised,
      accent: colors.accent,
      accentInk: colors.accentInk,
    });
  }, [colors]);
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
