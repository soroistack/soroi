import { X } from "lucide-react";
import { cn } from "../theme/class-names";
import type { BulkAction } from "./table-types";

interface BulkActionBarProps {
  selectedIds: string[];
  actions: readonly BulkAction[];
  onClear: () => void;
}

export function BulkActionBar({
  selectedIds,
  actions,
  onClear,
}: BulkActionBarProps) {
  return (
    <div className="pointer-events-none sticky bottom-4 z-20 -mt-14 flex justify-center px-4">
      <div
        role="toolbar"
        aria-label="Bulk actions"
        className="bg-sidebar text-sidebar-fg rounded-card shadow-bar pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto p-1.5 pl-4"
      >
        <span className="mr-2 text-sm font-medium whitespace-nowrap tabular-nums">
          {selectedIds.length} selected
        </span>
        {actions.map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.label}
              type="button"
              onClick={() => action.onClick(selectedIds)}
              className={cn(
                "rounded-control flex h-8 shrink-0 cursor-pointer items-center gap-1.5 px-3 text-sm whitespace-nowrap transition-colors [&_svg]:size-4",
                action.tone === "primary"
                  ? "bg-accent text-accent-fg hover:bg-accent/90"
                  : action.tone === "danger"
                    ? "hover:bg-sidebar-active text-danger"
                    : "hover:bg-sidebar-active",
              )}
            >
              {Icon ? <Icon /> : null}
              {action.label}
            </button>
          );
        })}
        <button
          type="button"
          onClick={onClear}
          aria-label="Clear selection"
          className="text-sidebar-muted hover:text-sidebar-fg rounded-control ml-1 flex size-8 shrink-0 cursor-pointer items-center justify-center"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}
