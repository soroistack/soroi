import type { AiSummary } from "~/features/summary/components/use-ai-summary";
import { cn } from "@soroi/ui";
import { NotebookPen } from "lucide-react";

// The AI as one of the people in the call. A host clicks it to see its summary and whiteboard.
export function AiTile({
  ai,
  host,
  className,
}: {
  ai: AiSummary;
  host: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      disabled={!host}
      onClick={ai.toggleOpen}
      aria-label={
        ai.opened
          ? "Close the AI summary"
          : "Open the AI summary and whiteboard"
      }
      aria-pressed={ai.opened}
      data-testid="ai-tile"
      className={cn(
        "rounded-panel relative grid min-h-0 cursor-pointer place-items-center overflow-hidden transition-colors disabled:cursor-default",
        ai.opened ? "bg-raised" : "bg-surface hover:not-disabled:bg-raised",
        className,
      )}
    >
      <span className="bg-accent text-accent-ink grid size-16 place-items-center rounded-full">
        <NotebookPen className="size-7" />
      </span>
      <span className="text-caption rounded-chip bg-canvas/80 text-fg absolute bottom-2 left-2 flex max-w-[calc(100%-1rem)] items-center gap-1.5 px-2 py-0.5 font-medium">
        <span className="truncate">AI</span>
        <span className="truncate opacity-70">
          {ai.agent ? "Writing the summary" : "Not here yet"}
        </span>
      </span>
    </button>
  );
}
