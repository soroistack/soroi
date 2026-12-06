import type { SaveStatus } from "~/features/tweak/use-option-save";
import { cn } from "~/ui/class-names";

const TEXT: Record<SaveStatus, string> = {
  saved: "Saved",
  pending: "Unsaved",
  saving: "Saving",
  conflict: "Not saved",
  error: "Save failed, retrying on the next change",
};

export function SaveStatusLabel({ status }: { status: SaveStatus }) {
  return (
    <span
      aria-live="polite"
      className={cn(
        "text-caption whitespace-nowrap",
        status === "saved" ? "text-fg-subtle" : "text-fg-muted",
        (status === "conflict" || status === "error") && "text-danger",
      )}
    >
      {TEXT[status]}
    </span>
  );
}
