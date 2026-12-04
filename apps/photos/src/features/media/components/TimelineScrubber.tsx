import type { MonthGroup } from "~/features/media/grouping";
import { useRef, useState } from "react";
import { monthLabel } from "~/features/media/dates";
import {
  monthAt,
  SCROLLER_ID,
  scrollTopFor,
  scrubberLayout,
  yearLabels,
} from "~/features/media/scrubber";
import { useScrollFraction } from "~/features/media/use-scroll-fraction";

const percent = (fraction: number) => `${fraction * 100}%`;

// The rail at the right edge: years, a dot per month, and the current place. Hover shows the month, drag scrolls.
export function TimelineScrubber({ months }: { months: MonthGroup[] }) {
  const layout = scrubberLayout(months);
  const position = useScrollFraction(layout);
  const track = useRef<HTMLDivElement>(null);
  const [pointer, setPointer] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  if (months.length < 2) return null;

  const fractionAt = (clientY: number) => {
    const box = track.current!.getBoundingClientRect();
    return Math.min(1, Math.max(0, (clientY - box.top) / box.height));
  };
  const scrubTo = (fraction: number) => {
    const scroller = document.getElementById(SCROLLER_ID);
    if (scroller) scroller.scrollTop = scrollTopFor(scroller, layout, fraction);
  };
  const hovered = pointer === null ? null : monthAt(layout, pointer);

  return (
    <div
      aria-hidden
      className="sticky top-0 z-10 h-dvh w-6 shrink-0 self-start pt-6 pb-32 select-none md:w-18 md:pb-24"
    >
      <div
        ref={track}
        className="relative h-full cursor-ns-resize touch-none"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          setDragging(true);
          const fraction = fractionAt(event.clientY);
          setPointer(fraction);
          scrubTo(fraction);
        }}
        onPointerMove={(event) => {
          const fraction = fractionAt(event.clientY);
          setPointer(fraction);
          if (dragging) scrubTo(fraction);
        }}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => {
          setDragging(false);
          setPointer(null);
        }}
        onPointerLeave={() => {
          if (!dragging) setPointer(null);
        }}
      >
        {layout.map((entry) => (
          <span
            key={entry.month}
            className="bg-fg-subtle/40 absolute right-1 size-1 -translate-y-1/2 rounded-full"
            style={{ top: percent(entry.start) }}
          />
        ))}
        {yearLabels(layout).map((label) => (
          <span
            key={label.year}
            className="text-fg-subtle absolute right-7 hidden -translate-y-1/2 font-mono text-xs tabular-nums md:block"
            style={{ top: percent(label.start) }}
          >
            {label.year}
          </span>
        ))}
        <span
          className="bg-accent absolute right-0 h-1 w-5 -translate-y-1/2 rounded-full"
          style={{ top: percent(position) }}
        />
        {hovered && pointer !== null ? (
          <>
            <span
              className="bg-fg/50 pointer-events-none absolute right-0 h-px w-full"
              style={{ top: percent(pointer) }}
            />
            <span
              className="bg-fg text-canvas rounded-chip shadow-menu pointer-events-none absolute right-full mr-1 -translate-y-1/2 px-2.5 py-1 text-xs font-medium whitespace-nowrap"
              style={{ top: percent(pointer) }}
            >
              {monthLabel(hovered.month)}
            </span>
          </>
        ) : null}
      </div>
    </div>
  );
}
