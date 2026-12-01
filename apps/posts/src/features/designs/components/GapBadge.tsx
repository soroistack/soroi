import type { Gap } from "~/features/designs/snap";
import { useState } from "react";

// A gap line with its size. Click the number and type a new one to set the gap exactly.
export function GapBadge({
  gap,
  width,
  height,
  onSet,
}: {
  gap: Gap;
  width: number;
  height: number;
  // Missing for gaps shown while dragging: those only inform.
  onSet?: (value: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const vertical = gap.side === "top" || gap.side === "bottom";
  const pct = (value: number, of: number) => `${(value / of) * 100}%`;
  const line = vertical
    ? {
        left: pct(gap.at, width),
        top: pct(gap.from, height),
        height: pct(gap.to - gap.from, height),
        width: 0,
        borderLeft: "1px dashed var(--guide)",
      }
    : {
        top: pct(gap.at, height),
        left: pct(gap.from, width),
        width: pct(gap.to - gap.from, width),
        height: 0,
        borderTop: "1px dashed var(--guide)",
      };
  const middle = (gap.from + gap.to) / 2;
  const badge = vertical
    ? { left: pct(gap.at, width), top: pct(middle, height) }
    : { left: pct(middle, width), top: pct(gap.at, height) };
  const value = Math.round(gap.value);
  return (
    <>
      <span aria-hidden className="pointer-events-none absolute" style={line} />
      <span
        className="pointer-events-auto absolute z-10 -translate-x-1/2 -translate-y-1/2"
        style={badge}
        onPointerDown={(event) => event.stopPropagation()}
      >
        {editing && onSet ? (
          <input
            type="number"
            autoFocus
            defaultValue={value}
            // Typing replaces the old size instead of adding to it.
            onFocus={(event) => event.currentTarget.select()}
            aria-label={`Gap ${gap.side} in pixels`}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                const next = Number(event.currentTarget.value);
                if (
                  Number.isFinite(next) &&
                  next >= 0 &&
                  next <= Math.max(width, height)
                )
                  onSet(next);
                setEditing(false);
              }
              if (event.key === "Escape") setEditing(false);
              event.stopPropagation();
            }}
            onBlur={() => setEditing(false)}
            className="guide-badge w-16 text-center outline-none"
          />
        ) : (
          <button
            type="button"
            disabled={!onSet}
            title={onSet ? "Click to set this gap" : undefined}
            onClick={() => setEditing(true)}
            className="guide-badge cursor-pointer tabular-nums disabled:cursor-default"
          >
            {value}
          </button>
        )}
      </span>
    </>
  );
}
