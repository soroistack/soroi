import { cn } from "@soroi/ui";
import { BOARD_TITLE } from "~/features/landing/demo-board";

// The person's own agent, in their terminal. It is not a part of Design.
export function AgentCard({
  prompt,
  typing,
  push,
}: {
  prompt: string;
  typing: boolean;
  push: "none" | "running" | "done";
}) {
  return (
    <div className="design-terminal rounded-panel shadow-menu text-caption flex flex-col gap-2 px-5 py-4 font-mono">
      <p className="opacity-60">Claude Code on Mari's laptop</p>
      <p className="min-h-10">
        <span className="design-prompt">&gt; </span>
        {prompt}
        {typing ? <span className="trail-caret" /> : null}
      </p>
      <p
        className={cn(
          "flex min-h-5 items-center gap-2 transition-opacity duration-150",
          push === "none" && "opacity-0",
        )}
      >
        <span data-state={push} className="design-light" />
        {push === "done"
          ? `Pushed to "${BOARD_TITLE}"`
          : "soroi design_push_board"}
      </p>
    </div>
  );
}
