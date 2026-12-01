import type { CSSProperties, Ref } from "react";
import type { CopyInput } from "~/features/copies/copy";
import type { DesignSpec } from "~/features/designs/spec";
import {
  backgroundOf,
  bodyFont,
  ctaStyle,
  headlineSize,
  headlineStyle,
} from "~/features/designs/canvas-style";
import { BannerCanvas } from "~/features/designs/components/BannerCanvas";
import { PostDecor } from "~/features/designs/components/PostDecor";
import { shapeOf } from "~/features/export/formats";

const PLACEHOLDER: CopyInput = {
  headline: "Your headline goes here",
  body: "",
  cta: "Learn more",
};

// `exact` renders at the real pixel size for export. Without it the canvas fills its parent's width.
export function PostCanvas({
  spec,
  copy,
  brand,
  width,
  height,
  exact = false,
  ref,
}: {
  spec: DesignSpec;
  copy: CopyInput | null;
  brand: string;
  width: number;
  height: number;
  exact?: boolean;
  ref?: Ref<HTMLDivElement>;
}) {
  const text = copy ?? PLACEHOLDER;
  const shape = shapeOf(width, height);
  const root: CSSProperties = {
    containerType: "size",
    position: "relative",
    overflow: "hidden",
    width: exact ? `${width}px` : "100%",
    height: exact ? `${height}px` : undefined,
    aspectRatio: `${width} / ${height}`,
    background: backgroundOf(spec),
    color: spec.ink,
    fontFamily: bodyFont,
  };

  if (shape === "banner") {
    return (
      <div ref={ref} style={root}>
        <BannerCanvas spec={spec} copy={text} brand={brand} />
      </div>
    );
  }

  const split = spec.layout === "split";
  const poster = spec.layout === "poster";
  const frame = spec.layout === "frame";
  const wide = shape === "wide";
  const tall = shape === "tall";
  // A poster keeps its text left, so the decor in the bottom right corner stays clear.
  const center = spec.align === "center" && !poster;
  // Small formats (the 300x250 ad) have no room for the body text.
  const showBody = Boolean(text.body) && Math.min(width, height) >= 320;
  const size = headlineSize(spec, text, shape);

  // Stories keep the top and bottom clear: Instagram draws its own bars there.
  const pad =
    shape === "tall"
      ? { top: "13cqh", bottom: "17cqh", side: "8cqw" }
      : { top: "7cqmin", bottom: "7cqmin", side: wide ? "6cqw" : "7cqmin" };

  // The split panel: right side on wide canvases, top part elsewhere.
  const panel: CSSProperties | null = split
    ? wide
      ? {
          position: "absolute",
          top: 0,
          right: 0,
          bottom: 0,
          width: "38%",
          background: spec.accent,
          overflow: "hidden",
        }
      : {
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: "40%",
          background: spec.accent,
          overflow: "hidden",
        }
    : null;
  const textArea: CSSProperties = split
    ? wide
      ? { left: 0, top: 0, bottom: 0, width: "62%" }
      : { left: 0, right: 0, bottom: 0, height: "60%" }
    : { inset: 0 };

  return (
    <div ref={ref} style={root}>
      {panel ? (
        <div style={panel}>
          <PostDecor spec={spec} color={spec.background} top={!wide} />
          {brand ? (
            <span
              style={{
                position: "absolute",
                top: pad.top,
                left: pad.side,
                color: spec.accentInk,
                fontWeight: 700,
                fontSize: "3cqmin",
                letterSpacing: "0.1em",
                textTransform: "uppercase",
              }}
            >
              {brand}
            </span>
          ) : null}
        </div>
      ) : (
        <PostDecor spec={spec} color={spec.accent} top={!poster} />
      )}
      {frame ? (
        <div
          aria-hidden
          style={{
            position: "absolute",
            inset: "3.2cqmin",
            border: `0.35cqmin solid ${spec.ink}`,
            opacity: 0.35,
          }}
        />
      ) : null}
      <div
        style={{
          position: "absolute",
          ...textArea,
          display: "flex",
          flexDirection: "column",
          justifyContent: poster ? "flex-start" : frame ? "center" : "flex-end",
          alignItems: center ? "center" : "flex-start",
          textAlign: center ? "center" : "left",
          gap: "3.2cqmin",
          paddingTop: split && !wide ? "5cqmin" : pad.top,
          paddingBottom: pad.bottom,
          paddingLeft: pad.side,
          // Wide canvases keep the text left of the decor.
          paddingRight: wide && !split && !center ? "34cqw" : pad.side,
        }}
      >
        {brand && !split ? (
          <span
            style={{
              position: frame ? "absolute" : "relative",
              top: frame ? "7cqmin" : undefined,
              marginBottom: poster || frame ? 0 : "auto",
              fontWeight: 700,
              fontSize: "3cqmin",
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              opacity: 0.8,
            }}
          >
            {brand}
          </span>
        ) : null}
        <h1
          style={{
            ...headlineStyle(spec, size),
            maxWidth: wide ? "100%" : "92%",
          }}
        >
          {text.headline}
        </h1>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: center ? "center" : "flex-start",
            gap: "3.2cqmin",
            // A poster pushes this block to the bottom, left of the decor.
            marginTop: poster ? "auto" : undefined,
            maxWidth:
              poster && spec.decor !== "none" && spec.decor !== "grid"
                ? "52%"
                : undefined,
          }}
        >
          {showBody ? (
            <p
              style={{
                margin: 0,
                fontSize: wide ? "4cqmin" : tall ? "4.4cqmin" : "3.7cqmin",
                lineHeight: 1.35,
                opacity: 0.86,
                maxWidth: poster ? undefined : "80%",
                textWrap: "pretty",
              }}
            >
              {text.body}
            </p>
          ) : null}
          <span style={ctaStyle(spec, wide ? 3.8 : tall ? 4 : 3.4)}>
            {text.cta}
          </span>
        </div>
      </div>
    </div>
  );
}
