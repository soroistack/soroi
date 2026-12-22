import type { CSSProperties } from "react";
import type { DeckLook } from "~/features/decks/deck";
import { ACCENTS } from "~/features/decks/deck";

// Lighter accents for dark slides, so they keep their contrast.
const DARK_ACCENTS: Record<DeckLook["accent"], string> = {
  blue: "#7aa2ff",
  teal: "#4cc2bd",
  green: "#6cc47a",
  amber: "#f2ad48",
  red: "#ff8577",
  graphite: "#c9ced6",
};

/** The colours of a slide as CSS variables. slides.css reads them. */
export function lookStyle(look: DeckLook) {
  const dark = look.theme === "dark";
  return {
    "--s-accent": dark ? DARK_ACCENTS[look.accent] : ACCENTS[look.accent],
    "--s-accent-solid": ACCENTS[look.accent],
  } as CSSProperties;
}
