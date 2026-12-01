import type { PointerEvent as ReactPointerEvent } from "react";
import type { Gap, Guide, Rect } from "~/features/designs/snap";
import { GapBadge } from "~/features/designs/components/GapBadge";

export type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

const HANDLES: { id: Handle; x: number; y: number; cursor: string }[] = [
  { id: "nw", x: 0, y: 0, cursor: "nwse-resize" },
  { id: "n", x: 0.5, y: 0, cursor: "ns-resize" },
  { id: "ne", x: 1, y: 0, cursor: "nesw-resize" },
  { id: "e", x: 1, y: 0.5, cursor: "ew-resize" },
  { id: "se", x: 1, y: 1, cursor: "nwse-resize" },
  { id: "s", x: 0.5, y: 1, cursor: "ns-resize" },
  { id: "sw", x: 0, y: 1, cursor: "nesw-resize" },
  { id: "w", x: 0, y: 0.5, cursor: "ew-resize" },
];

// Text grows down by itself, so it only gets width handles and corner handles that scale it.
const TEXT_HANDLES: Handle[] = ["nw", "ne", "e", "se", "sw", "w"];

// Selection boxes, resize handles, snap guides and gap sizes, drawn over the canvas.
export function EditorOverlay({
  rects,
  selected,
  width,
  height,
  guides,
  gaps,
  textSelected,
  onHandleDown,
  onGapSet,
}: {
  rects: Record<string, Rect>;
  selected: string[];
  width: number;
  height: number;
  guides: Guide[];
  gaps: { gap: Gap; editable: boolean }[];
  textSelected: boolean;
  onHandleDown: (handle: Handle, event: ReactPointerEvent) => void;
  onGapSet: (gap: Gap, value: number) => void;
}) {
  const pct = (value: number, of: number) => `${(value / of) * 100}%`;
  const box = (rect: Rect) => ({
    left: pct(rect.x, width),
    top: pct(rect.y, height),
    width: pct(rect.w, width),
    height: pct(rect.h, height),
  });
  const single = selected.length === 1 ? rects[selected[0]!] : undefined;
  const handles = textSelected
    ? HANDLES.filter((handle) => TEXT_HANDLES.includes(handle.id))
    : HANDLES;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {selected.map((id) => {
        const rect = rects[id];
        return rect ? (
          <span
            key={id}
            className="absolute outline-2 outline-[var(--guide)]"
            style={box(rect)}
          />
        ) : null;
      })}
      {guides.map((guide, i) =>
        guide.axis === "x" ? (
          <span
            key={i}
            className="absolute w-px bg-[var(--guide)]"
            style={{
              left: pct(guide.pos, width),
              top: pct(guide.from, height),
              height: pct(guide.to - guide.from, height),
            }}
          />
        ) : (
          <span
            key={i}
            className="absolute h-px bg-[var(--guide)]"
            style={{
              top: pct(guide.pos, height),
              left: pct(guide.from, width),
              width: pct(guide.to - guide.from, width),
            }}
          />
        ),
      )}
      {gaps.map(({ gap, editable }) => (
        <GapBadge
          key={gap.side}
          gap={gap}
          width={width}
          height={height}
          onSet={editable ? (value) => onGapSet(gap, value) : undefined}
        />
      ))}
      {single
        ? handles.map((handle) => (
            <span
              key={handle.id}
              className="pointer-events-auto absolute size-2.5 -translate-x-1/2 -translate-y-1/2 border-2 border-[var(--guide)] bg-white"
              style={{
                left: pct(single.x + single.w * handle.x, width),
                top: pct(single.y + single.h * handle.y, height),
                cursor: handle.cursor,
              }}
              onPointerDown={(event) => onHandleDown(handle.id, event)}
            />
          ))
        : null}
    </div>
  );
}
