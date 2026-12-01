import type { DesignSpec } from "~/features/designs/spec";
import { normalizeSpec } from "~/features/designs/spec";

// An empty canvas with only the headline and the button text, in the language's colors.
export function blankDesign(): DesignSpec {
  return normalizeSpec({
    name: "Blank",
    base: "instagram-portrait",
    background: "$background",
    nodes: [
      {
        type: "text",
        name: "Headline",
        bind: "headline",
        text: "Your headline",
        x: 96,
        y: 420,
        w: 888,
        h: 260,
        size: 110,
        weight: 700,
        lineHeight: 1,
        font: "$headline",
        color: "$ink",
        line2Color: "$accent",
      },
      {
        type: "text",
        name: "Button text",
        bind: "cta",
        text: "Learn more",
        x: 96,
        y: 1120,
        w: 888,
        h: 60,
        size: 44,
        weight: 700,
        font: "$headline",
        color: "$ink",
      },
    ],
  });
}
