import type { StackFrame } from "~/features/events/event-types";
import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { SourceLines } from "~/features/issues/components/SourceLines";
import { cn } from "~/ui/class-names";

// Shows the path without the URL origin, so browser and server frames read the same way.
function shortFile(file: string) {
  return file.replace(/^https?:\/\/[^/]+\//, "").replace(/^file:\/\//, "");
}

export function FrameItem({
  frame,
  defaultOpen,
}: {
  frame: StackFrame;
  defaultOpen: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const location = [shortFile(frame.file), frame.line, frame.column]
    .filter((part) => part !== null)
    .join(":");
  const canOpen = frame.context !== null;

  return (
    <div className={cn(!frame.inApp && "bg-raised/30")}>
      <button
        type="button"
        disabled={!canOpen}
        onClick={() => setOpen(!open)}
        aria-expanded={canOpen ? open : undefined}
        className="flex w-full min-w-0 cursor-pointer items-center gap-2 px-4 py-2 text-left disabled:cursor-default"
      >
        <ChevronRight
          className={cn(
            "text-fg-subtle size-3.5 shrink-0 transition-transform",
            open && "rotate-90",
            !canOpen && "invisible",
          )}
        />
        <span
          className={cn(
            "truncate font-mono text-sm",
            frame.inApp ? "text-fg" : "text-fg-subtle",
          )}
        >
          {frame.function ?? "<anonymous>"}
        </span>
        <span className="text-caption text-fg-subtle truncate font-mono">
          {location}
        </span>
      </button>
      {open && frame.context && frame.line !== null ? (
        <SourceLines context={frame.context} lineno={frame.line} />
      ) : null}
    </div>
  );
}
