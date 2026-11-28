import type { ClassValue } from "clsx";
import { clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Teaches tailwind-merge the custom radius tokens from styles.css so they replace each other.
const twMerge = extendTailwindMerge({
  extend: { theme: { radius: ["panel", "control", "chip"] } },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
