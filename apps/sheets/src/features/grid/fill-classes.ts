import type { Fill } from "~/features/workbooks/format";

// Full class names, so Tailwind finds them in the source.
export const FILL_CLASSES: Record<Fill, string> = {
  yellow: "bg-fill-yellow",
  green: "bg-fill-green",
  blue: "bg-fill-blue",
  red: "bg-fill-red",
  purple: "bg-fill-purple",
  gray: "bg-fill-gray",
};
