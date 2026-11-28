import type { RefObject } from "react";
import type { WorldRect } from "~/features/editor/editor-store";
import { useLayoutEffect, useState } from "react";
import { measureLines } from "~/features/dev-mode/measure";
import { worldRectOf } from "~/features/editor/canvas-geometry";
import { useEditor, useEditorStore } from "~/features/editor/use-editor";

type Measured = {
  selected: WorldRect[];
  hover: WorldRect | null;
  children: WorldRect[];
};

const EMPTY: Measured = { selected: [], hover: null, children: [] };

// Thin lines and labels keep their screen size at any zoom.
const px = (value: number) => `calc(${value}px / var(--zoom))`;

function Label({
  x,
  y,
  text,
  tone,
  below = false,
}: {
  x: number;
  y: number;
  text: string;
  tone: "select" | "measure";
  below?: boolean;
}) {
  return (
    <span
      className={
        tone === "select"
          ? "bg-select absolute rounded-sm text-white tabular-nums"
          : "bg-accent text-accent-ink absolute rounded-sm tabular-nums"
      }
      style={{
        left: x,
        top: y,
        fontSize: px(10),
        lineHeight: px(16),
        padding: `0 ${px(4)}`,
        transform: below
          ? `translate(-50%, ${px(6)})`
          : "translate(-50%, -50%)",
        whiteSpace: "nowrap",
      }}
    >
      {text}
    </span>
  );
}

// Everything drawn over the design: hover, size, redlines, padding, guides and the marquee.
// It lives inside the zoomed layer and works in world units, so panning does not re-measure.
export function CanvasOverlay({
  containerRef,
}: {
  containerRef: RefObject<HTMLDivElement | null>;
}) {
  const store = useEditorStore();
  const doc = useEditor((state) => state.doc);
  const selection = useEditor((state) => state.selection);
  const hoverId = useEditor((state) => state.hoverId);
  const measuring = useEditor((state) => state.measuring);
  const mode = useEditor((state) => state.mode);
  const guides = useEditor((state) => state.guides);
  const marquee = useEditor((state) => state.marquee);
  const [measured, setMeasured] = useState<Measured>(EMPTY);

  const single =
    selection.length === 1
      ? doc.nodes.find((node) => node.id === selection[0])
      : undefined;
  const showLayout =
    mode === "dev" && single?.type === "frame" && single.props.layout;

  // Auto layout decides where layers land, so the overlay reads their boxes from the DOM.
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const { viewport } = store.getState();
    const rect = (id: string) => worldRectOf(container, viewport, id);
    const childIds = showLayout
      ? doc.nodes
          .filter((node) => node.parentId === single!.id)
          .sort((a, b) => a.position - b.position)
          .map((node) => node.id)
      : [];
    const selected = selection
      .map(rect)
      .filter((item): item is WorldRect => item !== null);
    setMeasured({
      selected,
      hover: hoverId ? rect(hoverId) : null,
      children: childIds
        .map(rect)
        .filter((item): item is WorldRect => item !== null),
    });
    const box = selected[0] ?? null;
    const previous = store.getState().selectionBox;
    if (JSON.stringify(box) !== JSON.stringify(previous))
      store.set({ selectionBox: box });
  }, [containerRef, store, doc, selection, hoverId, showLayout, single]);

  const first = measured.selected[0];
  const showMeasure =
    (mode === "dev" || measuring) &&
    first &&
    measured.hover &&
    hoverId &&
    !selection.includes(hoverId);
  const lines = showMeasure ? measureLines(first, measured.hover!) : [];
  const layout = showLayout ? single!.props.layout! : null;

  return (
    <div className="pointer-events-none absolute top-0 left-0">
      {measured.hover && hoverId && !selection.includes(hoverId) ? (
        <div
          className="absolute"
          style={{
            left: measured.hover.x,
            top: measured.hover.y,
            width: measured.hover.width,
            height: measured.hover.height,
            outline: `${px(1)} solid var(--select)`,
          }}
        />
      ) : null}

      {layout && first ? (
        <>
          {[
            {
              left: first.x,
              top: first.y,
              width: first.width,
              height: layout.padding[0],
            },
            {
              left: first.x + first.width - layout.padding[1],
              top: first.y,
              width: layout.padding[1],
              height: first.height,
            },
            {
              left: first.x,
              top: first.y + first.height - layout.padding[2],
              width: first.width,
              height: layout.padding[2],
            },
            {
              left: first.x,
              top: first.y,
              width: layout.padding[3],
              height: first.height,
            },
          ].map((box, position) => (
            <div
              key={`pad-${position}`}
              className="absolute"
              style={{
                ...box,
                background:
                  "repeating-linear-gradient(45deg, color-mix(in oklch, var(--accent) 28%, transparent) 0 2px, transparent 2px 6px)",
              }}
            />
          ))}
          {measured.children.slice(1).map((child, position) => {
            const previous = measured.children[position]!;
            const box =
              layout.mode === "row"
                ? {
                    left: previous.x + previous.width,
                    top: Math.min(previous.y, child.y),
                    width: Math.max(0, child.x - previous.x - previous.width),
                    height: Math.max(previous.height, child.height),
                  }
                : {
                    left: Math.min(previous.x, child.x),
                    top: previous.y + previous.height,
                    width: Math.max(previous.width, child.width),
                    height: Math.max(0, child.y - previous.y - previous.height),
                  };
            return (
              <div
                key={`gap-${position}`}
                className="absolute"
                style={{
                  ...box,
                  background:
                    "color-mix(in oklch, var(--select) 22%, transparent)",
                }}
              />
            );
          })}
          {layout.padding[0] > 0 ? (
            <Label
              x={first.x + first.width / 2}
              y={first.y + layout.padding[0] / 2}
              text={String(layout.padding[0])}
              tone="measure"
            />
          ) : null}
          {layout.gap > 0 && measured.children.length > 1 ? (
            <Label
              x={
                layout.mode === "row"
                  ? measured.children[0]!.x +
                    measured.children[0]!.width +
                    layout.gap / 2
                  : first.x + first.width / 2
              }
              y={
                layout.mode === "row"
                  ? first.y + first.height / 2
                  : measured.children[0]!.y +
                    measured.children[0]!.height +
                    layout.gap / 2
              }
              text={`gap ${layout.gap}`}
              tone="select"
            />
          ) : null}
        </>
      ) : null}

      {lines.map((line, position) => (
        <div key={`line-${position}`}>
          <div
            className="bg-accent absolute"
            style={
              line.y1 === line.y2
                ? {
                    left: Math.min(line.x1, line.x2),
                    top: line.y1,
                    width: Math.abs(line.x2 - line.x1),
                    height: px(1),
                  }
                : {
                    left: line.x1,
                    top: Math.min(line.y1, line.y2),
                    width: px(1),
                    height: Math.abs(line.y2 - line.y1),
                  }
            }
          />
          <Label
            x={(line.x1 + line.x2) / 2}
            y={(line.y1 + line.y2) / 2}
            text={line.label}
            tone="measure"
          />
        </div>
      ))}

      {first && selection.length === 1 && mode === "design" ? (
        <Label
          x={first.x + first.width / 2}
          y={first.y + first.height}
          text={`${Math.round(first.width)} × ${Math.round(first.height)}`}
          tone="select"
          below
        />
      ) : null}

      {guides.map((guide, position) => (
        <div
          key={`guide-${position}`}
          className="absolute"
          style={{
            background: "var(--accent)",
            ...(guide.x1 === guide.x2
              ? {
                  left: guide.x1,
                  top: guide.y1,
                  width: px(1),
                  height: guide.y2 - guide.y1,
                }
              : {
                  left: guide.x1,
                  top: guide.y1,
                  width: guide.x2 - guide.x1,
                  height: px(1),
                }),
          }}
        />
      ))}

      {marquee ? (
        <div
          className="absolute"
          style={{
            left: marquee.x,
            top: marquee.y,
            width: marquee.width,
            height: marquee.height,
            border: `${px(1)} solid var(--select)`,
            background: "color-mix(in oklch, var(--select) 10%, transparent)",
          }}
        />
      ) : null}
    </div>
  );
}
