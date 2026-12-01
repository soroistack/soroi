import type { DesignSpec } from "~/features/designs/spec";
import { LAYOUTS } from "~/features/designs/spec";

export type Layout = (typeof LAYOUTS)[number];

export const LAYOUT_LABELS: Record<Layout, string> = {
  stack: "Stack",
  split: "Split",
  frame: "Frame",
  poster: "Poster",
  card: "Card",
};

// Starting points for a design made by hand. A design language replaces font and colors.
export function templateSpec(layout: Layout): DesignSpec {
  return {
    name: LAYOUT_LABELS[layout],
    layout,
    font: layout === "card" ? "sofia-condensed" : "bricolage",
    align: layout === "frame" ? "center" : "left",
    size: layout === "poster" ? "xl" : "l",
    uppercase: false,
    decor:
      layout === "poster" ? "circle" : layout === "split" ? "corner" : "none",
    background: "#f3efe8",
    background2: null,
    ink: "#1a1816",
    accent: "#e8462e",
    accentInk: "#ffffff",
  };
}
