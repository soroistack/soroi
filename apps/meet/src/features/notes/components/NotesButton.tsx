import { cn } from "@soroi/ui";
import { Captions } from "lucide-react";

export function NotesButton({
  open,
  onClick,
}: {
  open: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Transcript and AI"
      aria-pressed={open}
      title="Transcript and AI"
      className={cn(
        "grid size-12 shrink-0 cursor-pointer place-items-center rounded-full transition-colors",
        open
          ? "bg-accent text-accent-ink"
          : "bg-raised text-fg hover:bg-line-strong",
      )}
    >
      <Captions className="size-5" />
    </button>
  );
}
