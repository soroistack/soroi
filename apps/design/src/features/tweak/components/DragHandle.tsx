import type { PointerEvent as ReactPointerEvent } from "react";
import { useRef, useState } from "react";
import { cn } from "~/ui/class-names";

export interface HandleDrag {
  // Screen pixels moved since the press.
  dx: number;
  dy: number;
  alt: boolean;
  shift: boolean;
}

// A small grip on the overlay. It reports the drag; the caller turns it into a CSS value.
export function DragHandle({
  x,
  y,
  axis,
  tone,
  label,
  title,
  onStart,
  onDrag,
  onEnd,
}: {
  x: number;
  y: number;
  axis: "x" | "y";
  tone: "padding" | "margin" | "gap";
  label: string | null;
  title: string;
  onStart: () => void;
  onDrag: (drag: HandleDrag) => void;
  onEnd: () => void;
}) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const [active, setActive] = useState(false);

  function down(event: ReactPointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    start.current = { x: event.clientX, y: event.clientY };
    setActive(true);
    onStart();
  }

  function move(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!start.current) return;
    onDrag({
      dx: event.clientX - start.current.x,
      dy: event.clientY - start.current.y,
      alt: event.altKey,
      shift: event.shiftKey,
    });
  }

  function up() {
    if (!start.current) return;
    start.current = null;
    setActive(false);
    onEnd();
  }

  return (
    <button
      type="button"
      aria-label={title}
      title={title}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      style={{ left: x, top: y }}
      className={cn(
        "group pointer-events-auto absolute z-10 -translate-1/2 touch-none p-1.5",
        axis === "x" ? "cursor-ew-resize" : "cursor-ns-resize",
      )}
    >
      <span
        className={cn(
          "block rounded-full ring-2 ring-white transition-transform group-hover:scale-125",
          axis === "x" ? "h-3.5 w-1.5" : "h-1.5 w-3.5",
          tone === "padding" && "bg-add",
          tone === "margin" && "bg-warn",
          tone === "gap" && "bg-plasma",
          active && "scale-125",
        )}
      />
      {active && label !== null ? (
        <span className="bg-fg text-canvas text-2xs pointer-events-none absolute top-full left-1/2 mt-1 -translate-x-1/2 rounded-md px-1.5 py-0.5 font-mono whitespace-nowrap">
          {label}
        </span>
      ) : null}
    </button>
  );
}
