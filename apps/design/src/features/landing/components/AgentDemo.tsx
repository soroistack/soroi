import { useEffect, useState } from "react";
import { cn } from "@soroi/ui";
import { BoardStage } from "~/features/board/components/BoardStage";
import { PlacedDemoScreen } from "~/features/landing/components/PlacedDemoScreen";
import { BOARD_TITLE, rowOf, screenNames } from "~/features/landing/demo-board";

const layout = rowOf(["home", "home-phone", "book-phone"]);
const asks = [
  { id: "green", text: "Green, like our Antonovka apples" },
  { id: "square", text: "Square buttons, please" },
  { id: "typed", text: "Headings like on a typewriter" },
];

// Pressing a sentence again takes its change back. The push is played, the screens really change.
export function AgentDemo() {
  const [asked, setAsked] = useState<string[]>([]);
  const [pushed, setPushed] = useState<string[]>([]);
  const running = asked !== pushed;

  // effect: the agent needs a moment before its push arrives.
  useEffect(() => {
    const timer = setTimeout(() => setPushed(asked), 900);
    return () => clearTimeout(timer);
  }, [asked]);

  return (
    <div className="flex flex-col gap-4">
      <div className="design-terminal rounded-panel text-caption flex flex-col px-2 py-4 font-mono">
        <p className="px-3 pb-1 opacity-60">Claude Code on Mari's laptop</p>
        {asks.map((ask) => {
          const on = asked.includes(ask.id);
          return (
            <button
              key={ask.id}
              type="button"
              aria-pressed={on}
              onClick={() =>
                setAsked(
                  on ? asked.filter((id) => id !== ask.id) : [...asked, ask.id],
                )
              }
              className="design-ask rounded-control flex min-h-11 cursor-pointer items-center gap-2 px-3 text-left"
            >
              <span className="design-prompt">&gt;</span>
              <span className="mr-auto">{ask.text}</span>
              {on ? (
                <span
                  data-state={pushed.includes(ask.id) ? "done" : "running"}
                  className="design-light shrink-0"
                />
              ) : null}
            </button>
          );
        })}
        <p
          role="status"
          className={cn(
            "min-h-5 px-3 pt-2 transition-opacity duration-150",
            asked.length === 0 && !running && "opacity-60",
          )}
        >
          {running
            ? "soroi design_push_board"
            : asked.length > 0
              ? `Pushed to "${BOARD_TITLE}"`
              : "Nothing to push yet"}
        </p>
      </div>
      <div inert className="rounded-panel overflow-hidden">
        <div
          data-looks={pushed.join(" ")}
          className="design-board design-three relative"
        >
          <BoardStage
            layout={layout}
            names={screenNames}
            widths={false}
            selected={null}
            cursors={[]}
            renderScreen={(placed) => (
              <PlacedDemoScreen key={placed.id} placed={placed} />
            )}
          />
        </div>
      </div>
    </div>
  );
}
