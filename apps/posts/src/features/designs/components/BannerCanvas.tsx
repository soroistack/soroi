import type { CSSProperties } from "react";
import type { CopyInput } from "~/features/copies/copy";
import type { BlockId } from "~/features/designs/adjust";
import type { DesignSpec } from "~/features/designs/spec";
import {
  backgroundOf,
  bodyFont,
  ctaStyle,
  headlineStyle,
} from "~/features/designs/canvas-style";

// Leaderboard-like strips: one row of brand, headline and button. The body does not fit.
export function BannerCanvas({
  spec,
  copy,
  brand,
  adj,
}: {
  spec: DesignSpec;
  copy: CopyInput;
  brand: string;
  adj: (block: BlockId) => CSSProperties;
}) {
  const headline = Math.min(
    30,
    30 * Math.sqrt(28 / Math.max(copy.headline.length, 28)),
  );
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        alignItems: "center",
        gap: "8cqh",
        padding: "0 12cqh 0 0",
        background: backgroundOf(spec),
        color: spec.ink,
      }}
    >
      <div
        aria-hidden
        style={{ alignSelf: "stretch", width: "7cqh", background: spec.accent }}
      />
      {brand ? (
        <span
          data-block="kicker"
          style={{
            ...adj("kicker"),
            fontFamily: bodyFont,
            fontWeight: 700,
            fontSize: "13cqh",
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            opacity: 0.8,
            whiteSpace: "nowrap",
          }}
        >
          {brand}
        </span>
      ) : null}
      <p
        data-block="headline"
        style={{
          ...adj("headline"),
          ...headlineStyle(spec, 0),
          fontSize: `${headline}cqh`,
          flex: 1,
          minWidth: 0,
        }}
      >
        {copy.headline}
      </p>
      <span
        data-block="cta"
        style={{
          ...ctaStyle(spec, 0),
          fontSize: "15cqh",
          padding: "9cqh 16cqh",
          alignSelf: "center",
          ...adj("cta"),
        }}
      >
        {copy.cta}
      </span>
    </div>
  );
}
