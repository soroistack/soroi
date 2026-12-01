import type { CSSProperties } from "react";
import type { CopyInput } from "~/features/copies/copy";
import type { DesignSpec } from "~/features/designs/spec";
import type { Shape } from "~/features/export/formats";
import { FONTS } from "~/features/designs/spec";

// Sizes are container query units of the canvas: 1cqmin is 1% of its shorter side.
// The same spec so renders the same in a 200px preview and a 1080px export.

const HEADLINE = { m: 8.5, l: 10.5, xl: 13 } as const;

export function headlineSize(spec: DesignSpec, copy: CopyInput, shape: Shape) {
  const chars = copy.headline.length;
  const fit = chars <= 18 ? 1 : Math.max(0.5, Math.sqrt(18 / chars));
  const poster = spec.layout === "poster" ? 1.2 : 1;
  // A wide canvas measures from its height, but its text column is short. Keep lines from wrapping per word.
  const wide = shape === "wide" ? 0.95 : 1;
  return HEADLINE[spec.size] * fit * poster * wide;
}

export function backgroundOf(spec: DesignSpec) {
  return spec.background2
    ? `linear-gradient(160deg, ${spec.background} 0%, ${spec.background2} 100%)`
    : spec.background;
}

export function headlineStyle(spec: DesignSpec, size: number): CSSProperties {
  const font = FONTS[spec.font];
  const serif = spec.font === "fraunces" || spec.font === "dm-serif";
  return {
    margin: 0,
    fontFamily: font.family,
    fontWeight: font.weight,
    fontSize: `${size}cqmin`,
    lineHeight: serif ? 1.06 : 1.0,
    letterSpacing: spec.uppercase ? "0" : "-0.025em",
    textTransform: spec.uppercase ? "uppercase" : "none",
    textWrap: "balance",
    // A headline may hold one line break.
    whiteSpace: "pre-line",
  };
}

export function ctaStyle(spec: DesignSpec, size: number): CSSProperties {
  const pill =
    spec.font === "bricolage" ||
    spec.font === "unbounded" ||
    spec.font === "space-grotesk";
  return {
    display: "inline-flex",
    alignItems: "center",
    background: spec.accent,
    color: spec.accentInk,
    fontFamily: '"Instrument Sans Variable", sans-serif',
    fontWeight: 650,
    fontSize: `${size}cqmin`,
    lineHeight: 1,
    padding: `${size * 0.62}cqmin ${size * 1.2}cqmin`,
    borderRadius: pill ? "999px" : `${size * 0.22}cqmin`,
    maxWidth: "100%",
    textWrap: "balance",
  };
}

export const bodyFont = '"Instrument Sans Variable", sans-serif';
