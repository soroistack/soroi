import type { Tone } from "~/features/workspaces/workspaces";

// Full class names, so Tailwind finds them. Each tone has a text color and a tinted chip.
export const toneText: Record<Tone, string> = {
  gray: "text-tone-gray",
  banana: "text-tone-banana",
  sky: "text-tone-sky",
  leaf: "text-tone-leaf",
  berry: "text-tone-berry",
  violet: "text-tone-violet",
  orange: "text-tone-orange",
  teal: "text-tone-teal",
};

export const toneDot: Record<Tone, string> = {
  gray: "bg-tone-gray",
  banana: "bg-tone-banana",
  sky: "bg-tone-sky",
  leaf: "bg-tone-leaf",
  berry: "bg-tone-berry",
  violet: "bg-tone-violet",
  orange: "bg-tone-orange",
  teal: "bg-tone-teal",
};

export const toneBar: Record<Tone, string> = {
  gray: "bg-tone-gray/50",
  banana: "bg-tone-banana",
  sky: "bg-tone-sky",
  leaf: "bg-tone-leaf",
  berry: "bg-tone-berry",
  violet: "bg-tone-violet",
  orange: "bg-tone-orange",
  teal: "bg-tone-teal",
};
