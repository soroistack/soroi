import type { SheetRowData } from "~/features/translations/translation-types";
import { cn } from "~/ui/class-names";

interface SheetGridCellProps {
  cell: SheetRowData["cells"][string] | null;
  // The unsaved text, or null when the cell has no pending edit.
  pending: string | null;
  selected: boolean;
  // Languages whose text changed after this one. Empty when the text is in sync.
  staleSince: string[];
}

export function SheetGridCell({
  cell,
  pending,
  selected,
  staleSince,
}: SheetGridCellProps) {
  const value = cell?.value ?? null;
  const changedOnBranch = Boolean(cell?.changed);
  const shown = pending ?? value;
  const title = [
    shown,
    changedOnBranch
      ? `Changed on this branch. Main: ${cell?.mainValue ?? "no text"}`
      : null,
    staleSince.length > 0
      ? `May be out of sync: ${staleSince.map((code) => code.toUpperCase()).join(", ")} changed after this text.`
      : null,
  ]
    .filter(Boolean)
    .join("\n\n");

  return (
    <td
      title={title || undefined}
      className={cn(
        "border-line h-11 border-b px-3",
        selected ? "bg-raised" : "group-hover:bg-raised/60",
      )}
    >
      <span className="flex min-w-0 items-center gap-2">
        {pending !== null ? (
          <span className="bg-accent size-1.5 shrink-0 rounded-full" />
        ) : changedOnBranch ? (
          <span
            aria-label="Changed on this branch"
            className="bg-accent size-1.5 shrink-0 rounded-full"
          />
        ) : staleSince.length > 0 ? (
          <span
            aria-label="May be out of sync"
            className="border-warn size-1.5 shrink-0 rounded-full border"
          />
        ) : null}
        {shown ? (
          <span className={cn("truncate", pending !== null && "text-accent")}>
            {shown}
          </span>
        ) : (
          <span className="text-danger/80 text-caption">
            {pending === "" ? "Cleared" : "Missing"}
          </span>
        )}
      </span>
    </td>
  );
}
