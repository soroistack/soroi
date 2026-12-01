import type { CopyInput } from "~/features/copies/copy";
import type { DesignSpec } from "~/features/designs/spec";

// What the design language editor previews. The language replaces its font and colors.
export const SAMPLE_COPY: CopyInput = {
  kicker: "Three reasons, briefly:",
  headline: "Why call\nus first?",
  body: "We come to you, at a time that suits you.",
  cta: "We come to where you are.",
  points: [
    { title: "Saves time", text: "No queue, no waiting room." },
    { title: "Easy", text: "Stay inside while we work." },
    { title: "Saves money", text: "Several cars at one address cost less." },
  ],
};

export const SAMPLE_SPECS: DesignSpec[] = [
  {
    name: "Card",
    layout: "card",
    font: "bricolage",
    align: "left",
    size: "l",
    uppercase: false,
    decor: "none",
    background: "#f3efe8",
    background2: null,
    ink: "#1a1816",
    accent: "#e8462e",
    accentInk: "#ffffff",
  },
  {
    name: "Poster",
    layout: "poster",
    font: "bricolage",
    align: "left",
    size: "l",
    uppercase: false,
    decor: "circle",
    background: "#1a1816",
    background2: null,
    ink: "#ffffff",
    accent: "#e8462e",
    accentInk: "#ffffff",
  },
];
