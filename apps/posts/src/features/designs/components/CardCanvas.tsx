import type { CSSProperties } from "react";
import type { CopyInput } from "~/features/copies/copy";
import type { BlockId } from "~/features/designs/adjust";
import type { DesignSpec } from "~/features/designs/spec";
import type { Shape } from "~/features/export/formats";
import type { Language } from "~/features/languages/language";
import { readableOn } from "~/features/designs/contrast";
import { FONTS } from "~/features/designs/spec";

// Kicker, a two-line headline with the second line in the accent, one big card, then a closing
// line and the footer. Wide canvases put the card on the right.
export function CardCanvas({
  spec,
  copy,
  brand,
  language,
  shape,
  bodyFamily,
  showBody,
  adj,
}: {
  spec: DesignSpec;
  copy: CopyInput;
  brand: string;
  language: Language | null;
  shape: Exclude<Shape, "banner">;
  bodyFamily: string;
  showBody: boolean;
  // The hand edits of each block.
  adj: (block: BlockId) => CSSProperties;
}) {
  const wide = shape === "wide";
  const font = FONTS[spec.font];
  const surface =
    language?.colors.surface ??
    `color-mix(in srgb, ${spec.ink} 7%, ${spec.background})`;
  const cardInk = language
    ? readableOn(language.colors.ink, [language.colors.surface])
    : spec.ink;
  const muted =
    language?.colors.muted ??
    `color-mix(in srgb, ${spec.ink} 68%, ${spec.background})`;
  const radius = `${(language?.radius ?? 40) / 10.8}cqmin`;
  const [first, ...rest] = copy.headline.split("\n");
  const chars = copy.headline.length;
  const fit = chars <= 22 ? 1 : Math.max(0.55, Math.sqrt(22 / chars));
  const headline = (wide ? 11 : 12.6) * fit;
  const kicker = copy.kicker || brand;
  const display = { fontFamily: font.family, fontWeight: font.weight };

  const card =
    copy.points.length > 0 ? (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          flex: 1,
          padding: wide ? "1cqmin 5cqmin" : "1.5cqmin 4.4cqmin",
          boxSizing: "border-box",
        }}
      >
        {copy.points.map((point, i) => (
          <div
            key={i}
            style={{
              flex: 1,
              display: "flex",
              alignItems: "center",
              gap: "3cqmin",
              borderTop:
                i === 0
                  ? "none"
                  : `0.2cqmin solid color-mix(in srgb, ${muted} 25%, transparent)`,
            }}
          >
            <span
              style={{
                ...display,
                width: "10cqmin",
                flex: "none",
                fontSize: "8.9cqmin",
                lineHeight: 1,
                color: spec.accent === spec.background ? cardInk : spec.accent,
              }}
            >
              {String(i + 1).padStart(2, "0")}
            </span>
            <span
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "0.9cqmin",
              }}
            >
              <span
                style={{
                  ...display,
                  fontSize: "4.8cqmin",
                  lineHeight: 1,
                  color: cardInk,
                }}
              >
                {point.title}
              </span>
              {point.text ? (
                <span
                  style={{
                    fontSize: "2.6cqmin",
                    lineHeight: 1.35,
                    color: muted,
                  }}
                >
                  {point.text}
                </span>
              ) : null}
            </span>
          </div>
        ))}
      </div>
    ) : showBody && copy.body ? (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          flex: 1,
          padding: "4.4cqmin",
          boxSizing: "border-box",
          ...display,
          fontSize: wide ? "5.4cqmin" : "6cqmin",
          lineHeight: 1.08,
          color: cardInk,
          textWrap: "balance",
        }}
      >
        {copy.body}
      </div>
    ) : null;

  const closing = (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.6cqmin" }}>
      <span
        data-block="cta"
        style={{
          ...display,
          fontSize: "4.1cqmin",
          lineHeight: 1.1,
          ...adj("cta"),
        }}
      >
        {copy.cta}
      </span>
      {language?.footer ? (
        <span
          style={{
            fontSize: "3cqmin",
            fontWeight: 500,
            lineHeight: 1.4,
            color: muted,
          }}
        >
          {language.footer}
        </span>
      ) : null}
    </div>
  );

  const title = (
    <div style={{ display: "flex", flexDirection: "column", gap: "2.4cqmin" }}>
      {kicker ? (
        <span
          data-block="kicker"
          style={{
            fontSize: "3cqmin",
            fontWeight: 500,
            color: muted,
            ...adj("kicker"),
          }}
        >
          {kicker}
        </span>
      ) : null}
      <h1
        data-block="headline"
        style={{
          ...adj("headline"),
          ...display,
          margin: 0,
          fontSize: `${headline}cqmin`,
          lineHeight: 0.96,
          letterSpacing: "-0.01em",
          textTransform: spec.uppercase ? "uppercase" : "none",
          textWrap: "balance",
        }}
      >
        {first}
        {rest.length > 0 ? (
          <>
            <br />
            <span
              style={{
                color: spec.accent === spec.background ? spec.ink : spec.accent,
              }}
            >
              {rest.join(" ")}
            </span>
          </>
        ) : null}
      </h1>
    </div>
  );

  // A hidden card keeps its space: it is what pushes the closing line to the bottom.
  const cardBox =
    card && adj("card").display !== "none" ? (
      <div
        data-block="card"
        style={{
          flex: 1,
          minHeight: 0,
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          background: surface,
          borderRadius: radius,
          ...adj("card"),
        }}
      >
        {card}
      </div>
    ) : (
      <div style={{ flex: 1 }} />
    );

  if (wide) {
    return (
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          gap: "5cqmin",
          padding: "7cqmin 6cqw",
          boxSizing: "border-box",
          fontFamily: bodyFamily,
        }}
      >
        <div
          style={{
            width: "52%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          {title}
          {closing}
        </div>
        {cardBox}
      </div>
    );
  }

  const tall = shape === "tall";
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        flexDirection: "column",
        gap: "3.6cqmin",
        // Stories keep the top and bottom clear: Instagram draws its own bars there.
        padding: tall ? "13cqh 8.9cqw 15cqh" : "7.8cqmin 8.9cqw 7cqmin",
        boxSizing: "border-box",
        fontFamily: bodyFamily,
      }}
    >
      {title}
      {cardBox}
      {closing}
    </div>
  );
}
