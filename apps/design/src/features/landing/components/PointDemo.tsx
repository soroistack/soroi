import type { PointerEvent } from "react";
import type { RemoteCursor } from "~/features/live/use-live-board";
import { useEffect, useRef, useState } from "react";
import { BoardStage } from "~/features/board/components/BoardStage";
import { BoardBar } from "~/features/landing/components/BoardBar";
import { PlacedDemoScreen } from "~/features/landing/components/PlacedDemoScreen";
import { people, rowOf, screenNames } from "~/features/landing/demo-board";

const layout = rowOf(["book", "book-phone"]);
// Where Jaan points, one place after the other.
const stops = [
  { x: 380, y: 560 },
  { x: 940, y: 300 },
  { x: 1440, y: 330 },
];

// The same board in two windows. Both draw the cursors in board coordinates, so a different
// zoom still shows the same place.
export function PointDemo() {
  const board = useRef<HTMLDivElement>(null);
  const [point, setPoint] = useState<{ x: number; y: number } | null>(null);
  const [stop, setStop] = useState(0);

  // effect: Jaan moves only for people who have motion on.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(
      () => setStop((old) => (old + 1) % stops.length),
      2600,
    );
    return () => clearInterval(timer);
  }, []);

  const jaan: RemoteCursor[] = [{ ...people.jaan, ...stops[stop]! }];
  const you: RemoteCursor[] = [
    { ...people.you, x: point?.x ?? null, y: point?.y ?? null },
  ];

  function follow(event: PointerEvent) {
    const first = board.current?.querySelector("[data-first]");
    if (!first) return;
    const box = first.getBoundingClientRect();
    const zoom = box.width / layout.screens[0]!.width;
    setPoint({
      x: (event.clientX - box.left) / zoom,
      y: (event.clientY - box.top) / zoom,
    });
  }

  return (
    <div className="design-windows">
      <div className="rounded-panel shadow-panel overflow-hidden">
        <BoardBar details="Your window" cursors={jaan} />
        <div
          ref={board}
          onPointerDown={follow}
          onPointerMove={follow}
          onPointerLeave={() => setPoint(null)}
          className="design-board design-mine relative touch-pan-y overflow-hidden select-none"
        >
          <BoardStage
            layout={layout}
            names={screenNames}
            widths={false}
            selected={null}
            cursors={jaan}
            renderScreen={(placed) => (
              <div
                key={placed.id}
                inert
                data-first={placed.id === "book" || undefined}
                className="absolute"
                style={{ width: placed.width, height: placed.height }}
              >
                <PlacedDemoScreen placed={placed} />
              </div>
            )}
          />
        </div>
      </div>
      <div
        inert
        className="design-jaan rounded-panel shadow-menu overflow-hidden"
      >
        <BoardBar details="Jaan's window" cursors={you} />
        <div className="design-board design-his relative overflow-hidden">
          <BoardStage
            layout={layout}
            names={screenNames}
            widths={false}
            selected={null}
            cursors={you}
            renderScreen={(placed) => (
              <PlacedDemoScreen key={placed.id} placed={placed} />
            )}
          />
        </div>
      </div>
    </div>
  );
}
