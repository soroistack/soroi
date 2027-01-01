import type { ReactNode } from "react";
import type { BoardLayout, PlacedScreen } from "~/features/board/board-layout";
import type { RemoteCursor } from "~/features/live/use-live-board";
import { RemoteCursorMark } from "~/features/board/components/RemoteCursorMark";
import { cn } from "~/ui/class-names";

const onStage = (x: number, y: number) => ({
  left: `calc(var(--x) + ${x}px * var(--zoom))`,
  top: `calc(var(--y) + ${y}px * var(--zoom))`,
});

// The screens with their names, the section names and other people's cursors. The camera comes
// from the parent as the CSS variables --x, --y and --zoom.
export function BoardStage({
  layout,
  names,
  widths,
  selected,
  cursors,
  renderScreen,
}: {
  layout: BoardLayout;
  names: ReadonlyMap<string, string>;
  // Shows the width of a screen after its name.
  widths: boolean;
  selected: string | null;
  cursors: RemoteCursor[];
  renderScreen: (screen: PlacedScreen) => ReactNode;
}) {
  return (
    <>
      <div
        className="absolute top-0 left-0 origin-top-left"
        style={{
          transform: "translate(var(--x), var(--y)) scale(var(--zoom))",
        }}
      >
        {layout.screens.map(renderScreen)}
      </div>
      <div className="pointer-events-none absolute inset-0">
        {layout.sections.map((section) => {
          const at = onStage(section.x, section.y);
          return (
            <h2
              key={section.name}
              className="text-fg absolute -mt-14 text-sm font-semibold whitespace-nowrap"
              style={at}
            >
              {section.name}
            </h2>
          );
        })}
        {layout.screens.map((placed) => {
          const active = selected === placed.id;
          return (
            <p
              key={placed.id}
              className={cn(
                "text-caption absolute -mt-6.5 -ml-1.5 truncate rounded-md px-1.5 py-0.5",
                active ? "bg-select text-white" : "text-fg-muted",
              )}
              style={{
                ...onStage(placed.x, placed.y),
                maxWidth: `max(48px, ${placed.width}px * var(--zoom) + 12px)`,
              }}
            >
              {names.get(placed.id)}
              {widths ? (
                <span className={active ? "text-white/70" : "text-fg-subtle"}>
                  {" "}
                  {placed.width}
                </span>
              ) : null}
            </p>
          );
        })}
        {cursors.map((cursor) =>
          cursor.x === null || cursor.y === null ? null : (
            <RemoteCursorMark
              key={cursor.session}
              name={cursor.name}
              hue={cursor.hue}
              {...onStage(cursor.x, cursor.y)}
            />
          ),
        )}
      </div>
    </>
  );
}
