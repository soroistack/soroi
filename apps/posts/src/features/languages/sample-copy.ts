import type { CopyInput } from "~/features/copies/copy";
import {
  LANGUAGE_FONTS,
  LANGUAGE_PALETTE,
  pointsDesign,
  posterDesign,
} from "~/features/designs/samples";

// What the design language editor previews. Both designs use only language colors and fonts.
export const SAMPLE_COPY: CopyInput = {
  kicker: "Three reasons, briefly:",
  headline: "Why call\nus first?",
  body: "We come to you, at a time that suits you.",
  cta: "Book a time",
  points: [
    { title: "Saves time", text: "No queue, no waiting room." },
    { title: "Easy", text: "Stay inside while we work." },
    { title: "Saves money", text: "Several cars at one address cost less." },
  ],
};

export const SAMPLE_SPECS = [
  pointsDesign("Points", LANGUAGE_PALETTE, LANGUAGE_FONTS),
  posterDesign("Poster", LANGUAGE_PALETTE, LANGUAGE_FONTS, false),
];
