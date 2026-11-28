import type {
  PendingEdits,
  SheetRowData,
} from "~/features/translations/translation-types";
import { Link } from "@tanstack/react-router";
import { SheetGridCell } from "~/features/translations/components/SheetGridCell";
import { cellId } from "~/features/translations/translation-types";
import { cn } from "~/ui/class-names";

interface SheetGridRowProps {
  id: string;
  row: SheetRowData;
  locales: { code: string; name: string }[];
  pending: PendingEdits;
  hasPending: boolean;
  selected: boolean;
  onSelect: () => void;
}

export function SheetGridRow({
  id,
  row,
  locales,
  pending,
  hasPending,
  selected,
  onSelect,
}: SheetGridRowProps) {
  return (
    <tr
      id={id}
      onClick={onSelect}
      aria-selected={selected}
      className="group cursor-pointer"
    >
      <th
        scope="row"
        className={cn(
          "border-line sticky left-0 z-10 h-11 border-b px-4 text-left font-normal sm:pl-8",
          selected
            ? "bg-raised shadow-cell-edited"
            : "bg-canvas group-hover:bg-raised/60",
        )}
      >
        <Link
          from="/p/$project/"
          search={(prev) => ({ ...prev, key: row.key })}
          resetScroll={false}
          replace
          tabIndex={-1}
          title={row.description || row.key}
          className="text-caption flex items-center gap-2 font-mono"
          onClick={(event) => event.stopPropagation()}
        >
          <span className="truncate">{row.key}</span>
          {hasPending ? (
            <span
              className="bg-accent size-1.5 shrink-0 rounded-full"
              aria-label="Unsaved changes"
            />
          ) : null}
        </Link>
      </th>
      {locales.map((locale) => (
        <SheetGridCell
          key={locale.code}
          cell={row.cells[locale.code] ?? null}
          pending={pending.get(cellId(row.key, locale.code))?.value ?? null}
          selected={selected}
          staleSince={row.stale[locale.code] ?? []}
        />
      ))}
    </tr>
  );
}
