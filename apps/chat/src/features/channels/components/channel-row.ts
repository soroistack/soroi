import { cn } from "@soroi/ui";

export const rowClass =
  "rounded-control flex h-8 items-center gap-2 px-2.5 text-sm transition-colors";

export function rowState(active: boolean, unread: boolean) {
  return cn(
    rowClass,
    active
      ? "bg-raised text-fg"
      : unread
        ? "text-fg hover:bg-raised/60 font-semibold"
        : "text-fg-muted hover:bg-raised/60 hover:text-fg",
  );
}
