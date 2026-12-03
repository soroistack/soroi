import type { ReactNode } from "react";
import { X } from "lucide-react";

export function SelectionBar({
  count,
  onClear,
  children,
}: {
  count: number;
  onClear: () => void;
  children: ReactNode;
}) {
  return (
    <div className="border-line bg-surface/95 sticky top-0 z-30 -mx-4 flex h-14 items-center gap-2 border-b px-4 backdrop-blur md:-mx-6 md:px-6">
      <button
        type="button"
        onClick={onClear}
        aria-label="Clear selection"
        className="rounded-chip text-fg-muted hover:bg-raised hover:text-fg grid size-8 cursor-pointer place-items-center"
      >
        <X className="size-4" />
      </button>
      <p className="flex-1 text-sm font-medium">{count} selected</p>
      <div className="flex items-center gap-1.5">{children}</div>
    </div>
  );
}
