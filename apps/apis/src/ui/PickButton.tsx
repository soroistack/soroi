import type { ReactNode } from "react";
import { cn } from "@soroi/ui";

export function PickButton({
  picked,
  onPick,
  children,
}: {
  picked: boolean;
  onPick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={picked}
      onClick={onPick}
      className={cn(
        "rounded-control min-h-11 cursor-pointer px-3 py-1.5 text-left text-sm font-medium transition-colors duration-150",
        picked
          ? "bg-accent/12 text-accent"
          : "text-fg-muted hover:bg-raised/60 hover:text-fg",
      )}
    >
      {children}
    </button>
  );
}
