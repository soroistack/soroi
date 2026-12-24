import type { Shape } from "~/features/summary/board";
import { useMemo } from "react";
import { cn } from "@soroi/ui";
import { drawingOf } from "~/features/summary/board-drawing";
import { BoardShape } from "~/features/summary/components/BoardShape";

// The AI's whiteboard, read only. It stays white in dark mode, like paper.
export function Whiteboard({
  board,
  className,
}: {
  board: Shape[];
  className?: string;
}) {
  const drawing = useMemo(() => drawingOf(board), [board]);
  return (
    <section
      aria-label="Whiteboard"
      data-testid="whiteboard"
      className={cn(
        "rounded-panel relative min-h-0 overflow-hidden bg-white",
        className,
      )}
    >
      {board.length === 0 ? (
        <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-neutral-600">
          The AI draws here while you talk.
        </p>
      ) : (
        <svg viewBox={drawing.viewBox} className="absolute inset-0 size-full">
          {drawing.items.map((shape) => (
            <BoardShape key={shape.id} shape={shape} />
          ))}
        </svg>
      )}
    </section>
  );
}
