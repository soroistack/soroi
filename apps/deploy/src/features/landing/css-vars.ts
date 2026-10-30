import type { CSSProperties } from "react";

// Inline CSS custom properties, e.g. a fill fraction that a utility class reads.
export function cssVars(vars: Record<`--${string}`, string | number>) {
  return vars as CSSProperties;
}
