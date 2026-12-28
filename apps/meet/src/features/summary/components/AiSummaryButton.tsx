import { cn } from "@soroi/ui";
import { NotebookPen } from "lucide-react";

export function AiSummaryButton({
  on,
  onClick,
}: {
  on: boolean;
  onClick: () => void;
}) {
  const label = on ? "Turn the AI summary off" : "Turn the AI summary on";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={on}
      title={label}
      className={cn(
        "grid size-12 shrink-0 cursor-pointer place-items-center rounded-full transition-colors",
        on
          ? "bg-accent text-accent-ink hover:bg-accent/85"
          : "bg-raised text-fg hover:bg-line-strong",
      )}
    >
      <NotebookPen className="size-5" />
    </button>
  );
}
