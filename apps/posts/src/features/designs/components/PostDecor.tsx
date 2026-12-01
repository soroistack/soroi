import type { CSSProperties } from "react";
import type { DesignSpec } from "~/features/designs/spec";

// The decor sits in the corner away from the text: top for bottom-heavy layouts, bottom for posters.
export function PostDecor({
  spec,
  color,
  top,
  style,
}: {
  spec: DesignSpec;
  color: string;
  top: boolean;
  // Hand edits: move, size or hide.
  style?: CSSProperties;
}) {
  const corner: CSSProperties = top
    ? { top: 0, right: 0 }
    : { bottom: 0, right: 0 };
  switch (spec.decor) {
    case "circle":
      return (
        <div
          aria-hidden
          data-block="decor"
          style={{
            ...style,
            position: "absolute",
            width: "64cqmin",
            height: "64cqmin",
            borderRadius: "50%",
            background: color,
            ...(top
              ? { top: "-20cqmin", right: "-16cqmin" }
              : { bottom: "-22cqmin", right: "-16cqmin" }),
          }}
        />
      );
    case "corner":
      return (
        <div
          aria-hidden
          data-block="decor"
          style={{
            ...style,
            position: "absolute",
            width: "38cqmin",
            height: "38cqmin",
            background: color,
            ...corner,
            [top ? "borderBottomLeftRadius" : "borderTopLeftRadius"]: "100%",
          }}
        />
      );
    case "stripes":
      return (
        <div
          aria-hidden
          data-block="decor"
          style={{
            ...style,
            position: "absolute",
            width: "46cqmin",
            height: "46cqmin",
            ...corner,
            backgroundImage: `repeating-linear-gradient(135deg, ${color} 0 2.2cqmin, transparent 2.2cqmin 4.8cqmin)`,
          }}
        />
      );
    case "grid":
      return (
        <div
          aria-hidden
          data-block="decor"
          style={{
            ...style,
            position: "absolute",
            inset: 0,
            opacity: 0.16,
            backgroundImage: `linear-gradient(${color} 1px, transparent 1px), linear-gradient(90deg, ${color} 1px, transparent 1px)`,
            backgroundSize: "9cqmin 9cqmin",
          }}
        />
      );
    default:
      return null;
  }
}
