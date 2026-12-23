import type { Board } from "~/features/notes/board";
import { cn } from "@soroi/ui";
import { BoardFlow } from "~/features/notes/components/BoardFlow";
import { BoardNotes } from "~/features/notes/components/BoardNotes";
import { BoardTable } from "~/features/notes/components/BoardTable";

export function BoardView({
  board,
  className,
}: {
  board: Board | null;
  className?: string;
}) {
  const empty = !board || (!board.title && board.blocks.length === 0);
  return (
    <section
      aria-label="Whiteboard"
      data-testid="whiteboard"
      className={cn(
        "bg-surface rounded-panel @container flex min-h-0 flex-col gap-6 overflow-auto p-5 sm:p-8",
        className,
      )}
    >
      {empty ? (
        <div className="m-auto flex max-w-sm flex-col gap-1 text-center">
          <p className="font-medium">The whiteboard is empty</p>
          <p className="text-fg-muted text-sm">
            An AI in the call draws here. Open Transcript and AI to connect
            yours.
          </p>
        </div>
      ) : (
        <>
          {board.title ? (
            <h2 className="font-display text-title font-medium tracking-tight wrap-anywhere">
              {board.title}
            </h2>
          ) : null}
          <div className="grid gap-x-10 gap-y-8 @2xl:grid-cols-2">
            {board.blocks.map((block, index) => {
              const key = `${block.kind}-${block.heading}-${index}`;
              if (block.kind === "notes")
                return <BoardNotes key={key} block={block} />;
              if (block.kind === "flow")
                return <BoardFlow key={key} block={block} />;
              return <BoardTable key={key} block={block} />;
            })}
          </div>
        </>
      )}
    </section>
  );
}
