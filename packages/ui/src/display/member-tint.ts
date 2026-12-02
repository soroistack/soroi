import type { CSSProperties } from "react";
import type { MemberColorId } from "@soroi/suite";
import { memberHue } from "@soroi/suite";

// Inline styles, so apps with their own theme file get the same colours. light-dark() follows the
// page's color-scheme. The tint is soft on purpose: it tells people apart without drawing the eye.
export function memberTint(color: MemberColorId): CSSProperties {
  const h = memberHue(color);
  return {
    backgroundColor: `light-dark(oklch(0.93 0.045 ${h}), oklch(0.34 0.055 ${h}))`,
    color: `light-dark(oklch(0.43 0.1 ${h}), oklch(0.87 0.07 ${h}))`,
    borderColor: `light-dark(oklch(0.84 0.06 ${h}), oklch(0.44 0.07 ${h}))`,
  };
}

export function memberSwatch(color: MemberColorId): CSSProperties {
  const h = memberHue(color);
  return {
    backgroundColor: `light-dark(oklch(0.74 0.11 ${h}), oklch(0.68 0.11 ${h}))`,
  };
}
