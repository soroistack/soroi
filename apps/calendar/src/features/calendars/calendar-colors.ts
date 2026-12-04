import type { MemberColorId } from "@soroi/suite";
import type { CSSProperties } from "react";
import { memberHue } from "@soroi/suite";

// Feeds the .cal-* classes in styles.css, which pick lightness for light and dark mode.
export function hueStyle(color: MemberColorId): CSSProperties {
  return { "--hue": memberHue(color) } as CSSProperties;
}

// The colour of Soroi Notes pages in the views: the Notes accent.
export const NOTES_HUE: CSSProperties = { "--hue": 155 } as CSSProperties;
