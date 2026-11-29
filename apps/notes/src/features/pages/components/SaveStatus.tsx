import type { SaveState } from "~/features/pages/components/use-autosave";
import { cn } from "~/ui/class-names";
import { formatRelative } from "~/ui/format-relative";

export function SaveStatus({
  state,
  updatedAt,
  now,
}: {
  state: SaveState;
  updatedAt: Date;
  now: Date;
}) {
  const label =
    state === "idle"
      ? `Edited ${formatRelative(updatedAt, now)}`
      : state === "saving"
        ? "Saving…"
        : state === "saved"
          ? "Saved"
          : "Not saved";
  return (
    <span
      aria-live="polite"
      className={cn(
        "text-caption flex shrink-0 items-center gap-1.5",
        state === "failed" ? "text-danger" : "text-fg-subtle",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "size-1.5 rounded-full transition-colors",
          state === "saving" && "bg-plasma animate-pulse",
          state === "saved" && "bg-accent",
          state === "idle" && "bg-line-strong",
          state === "failed" && "bg-danger",
        )}
      />
      {label}
    </span>
  );
}
