import type { ClassValue } from "clsx";
import { clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Teaches tailwind-merge the radius tokens from styles.css so they replace each other.
const twMerge = extendTailwindMerge({
  extend: {
    theme: { radius: ["chip", "control", "card"], text: ["2xs", "code"] },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
