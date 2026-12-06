import type { CSSProperties } from "react";
import type { HandleDrag } from "~/features/tweak/components/DragHandle";
import type { Rect, Side } from "~/features/tweak/tweak-dom";
import type { Tweak } from "~/features/tweak/use-tweak";
import { useRef, useState } from "react";
import { DragHandle } from "~/features/tweak/components/DragHandle";
import {
  boxOf,
  describe,
  gapRegions,
  SIDES,
  snap,
} from "~/features/tweak/tweak-dom";
import {
  applyStyle,
  captureStyle,
  styleChange,
} from "~/features/tweak/tweak-history";

const OPPOSITE: Record<Side, Side> = {
  top: "bottom",
  bottom: "top",
  left: "right",
  right: "left",
};

// Which way a drag grows the value: padding grows inwards, margin outwards.
const PADDING_SIGN: Record<Side, (drag: HandleDrag) => number> = {
  top: (drag) => drag.dy,
  bottom: (drag) => -drag.dy,
  left: (drag) => drag.dx,
  right: (drag) => -drag.dx,
};
const MARGIN_SIGN: Record<Side, (drag: HandleDrag) => number> = {
  top: (drag) => -drag.dy,
  bottom: (drag) => drag.dy,
  left: (drag) => -drag.dx,
  right: (drag) => drag.dx,
};

interface Active {
  key: string;
  properties: string[];
  start: number;
  before: Record<string, string>;
  value: number;
}

function bandsOf(rect: Rect, sides: Record<Side, number>, outside: boolean) {
  const { x, y, w, h } = rect;
  if (outside) {
    return [
      {
        x: x - sides.left,
        y: y - sides.top,
        w: w + sides.left + sides.right,
        h: sides.top,
      },
      {
        x: x - sides.left,
        y: y + h,
        w: w + sides.left + sides.right,
        h: sides.bottom,
      },
      { x: x - sides.left, y, w: sides.left, h },
      { x: x + w, y, w: sides.right, h },
    ];
  }
  return [
    { x, y, w, h: sides.top },
    { x, y: y + h - sides.bottom, w, h: sides.bottom },
    { x, y: y + sides.top, w: sides.left, h: h - sides.top - sides.bottom },
    {
      x: x + w - sides.right,
      y: y + sides.top,
      w: sides.right,
      h: h - sides.top - sides.bottom,
    },
  ];
}

// Boxes, bands and grips over the iframe. Document pixels times `scale` = screen pixels.
export function SelectionOverlay({
  tweak,
  scale,
}: {
  tweak: Tweak;
  scale: number;
}) {
  const [active, setActive] = useState<Active | null>(null);
  const activeRef = useRef<Active | null>(null);
  const { selected, hovered, editing, dropLine } = tweak;
  const place = (rect: Rect): CSSProperties => ({
    left: rect.x * scale,
    top: rect.y * scale,
    width: Math.max(0, rect.w * scale),
    height: Math.max(0, rect.h * scale),
  });

  const box = selected?.isConnected ? boxOf(selected) : null;
  const gaps = selected && box ? gapRegions(selected, box) : [];
  const hoverRect =
    hovered && hovered !== selected && hovered.isConnected && !active
      ? boxOf(hovered).rect
      : null;

  function begin(key: string, properties: string[], start: number) {
    if (!selected) return;
    const next = {
      key,
      properties,
      start,
      before: captureStyle(selected, properties),
      value: start,
    };
    activeRef.current = next;
    setActive(next);
  }

  function drag(amount: number, free: boolean) {
    const current = activeRef.current;
    if (!selected || !current) return;
    const value = snap(current.start + amount / scale, free);
    const values: Record<string, string> = {};
    for (const property of current.properties) values[property] = `${value}px`;
    applyStyle(selected, values);
    activeRef.current = { ...current, value };
    setActive(activeRef.current);
    tweak.refresh();
  }

  function end(label: string) {
    const current = activeRef.current;
    activeRef.current = null;
    setActive(null);
    if (!selected || !current) return;
    const after = captureStyle(selected, current.properties);
    tweak.commit(styleChange(selected, current.before, after, label));
  }

  const showHandles = box && !editing && selected?.tagName !== "BODY";
  const edgeHandles = box
    ? SIDES.flatMap((side) => {
        const { x, y, w, h } = box.rect;
        const pad = box.padding[side];
        const margin = box.margin[side];
        // Margin grips sit a little off the middle, so they never cover the padding grip.
        const offset = 18 / scale;
        const handles = {
          top: {
            pad: [x + w / 2, y + pad / 2],
            margin: [x + w / 2 + offset, y - margin / 2],
          },
          bottom: {
            pad: [x + w / 2, y + h - pad / 2],
            margin: [x + w / 2 + offset, y + h + margin / 2],
          },
          left: {
            pad: [x + pad / 2, y + h / 2],
            margin: [x - margin / 2, y + h / 2 + offset],
          },
          right: {
            pad: [x + w - pad / 2, y + h / 2],
            margin: [x + w + margin / 2, y + h / 2 + offset],
          },
        }[side];
        const axis = side === "left" || side === "right" ? "x" : "y";
        return [
          {
            key: `padding-${side}`,
            kind: "padding" as const,
            side,
            axis,
            at: handles.pad,
            start: pad,
            sign: PADDING_SIGN[side],
          },
          {
            key: `margin-${side}`,
            kind: "margin" as const,
            side,
            axis,
            at: handles.margin,
            start: margin,
            sign: MARGIN_SIGN[side],
          },
        ];
      })
    : [];

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {hoverRect ? (
        <div
          className="outline-select absolute outline-1"
          style={place(hoverRect)}
        />
      ) : null}
      {box ? (
        <>
          {bandsOf(box.rect, box.margin, true).map((band, index) => (
            <div
              key={`m${index}`}
              className="bg-warn/20 absolute"
              style={place(band)}
            />
          ))}
          {bandsOf(box.rect, box.padding, false).map((band, index) => (
            <div
              key={`p${index}`}
              className="bg-add/20 absolute"
              style={place(band)}
            />
          ))}
          {gaps.map((gap, index) => (
            <div
              key={`g${index}`}
              className="bg-plasma/25 absolute"
              style={place(gap.rect)}
            />
          ))}
          <div
            className="outline-select absolute outline-2"
            style={place(box.rect)}
          />
          <div
            className="bg-select text-2xs absolute -translate-y-full rounded-t-md px-1.5 py-0.5 font-mono whitespace-nowrap text-white"
            style={{ left: box.rect.x * scale, top: box.rect.y * scale }}
          >
            {describe(selected!).split(" ")[0]}{" "}
            <span className="opacity-75">
              {Math.round(box.rect.w)} x {Math.round(box.rect.h)}
            </span>
          </div>
        </>
      ) : null}
      {showHandles
        ? edgeHandles.map((handle) => (
            <DragHandle
              key={handle.key}
              x={handle.at[0]! * scale}
              y={handle.at[1]! * scale}
              axis={handle.axis as "x" | "y"}
              tone={handle.kind}
              title={`Drag to change ${handle.kind}-${handle.side}. Shift: both sides. Alt: 1 px steps.`}
              label={active?.key === handle.key ? `${active.value}` : null}
              onStart={() => begin(handle.key, [handle.key], handle.start)}
              onDrag={(event) => {
                const current = activeRef.current;
                if (current) {
                  const both = [
                    handle.key,
                    `${handle.kind}-${OPPOSITE[handle.side]}`,
                  ];
                  const wanted = event.shift ? both : [handle.key];
                  if (wanted.length !== current.properties.length && selected) {
                    // Shift pressed or released mid drag: restore, then track the new set.
                    applyStyle(selected, current.before);
                    activeRef.current = {
                      ...current,
                      properties: wanted,
                      before: captureStyle(selected, wanted),
                    };
                  }
                }
                drag(handle.sign(event), event.alt);
              }}
              onEnd={() => end(`Change ${handle.kind}`)}
            />
          ))
        : null}
      {showHandles
        ? gaps.map((gap, index) => {
            const property = gap.axis === "column" ? "column-gap" : "row-gap";
            const start = gap.axis === "column" ? box.columnGap : box.rowGap;
            const key = `${property}-${index}`;
            return (
              <DragHandle
                key={key}
                x={(gap.rect.x + gap.rect.w / 2) * scale}
                y={(gap.rect.y + gap.rect.h / 2) * scale}
                axis={gap.axis === "column" ? "x" : "y"}
                tone="gap"
                title="Drag to change the gap. Alt: 1 px steps."
                label={active?.key === key ? `${active.value}` : null}
                onStart={() => begin(key, [property], start)}
                onDrag={(event) =>
                  drag(gap.axis === "column" ? event.dx : event.dy, event.alt)
                }
                onEnd={() => end("Change gap")}
              />
            );
          })
        : null}
      {dropLine ? (
        <div
          className="bg-select absolute rounded-full"
          style={place(dropLine)}
        />
      ) : null}
    </div>
  );
}
