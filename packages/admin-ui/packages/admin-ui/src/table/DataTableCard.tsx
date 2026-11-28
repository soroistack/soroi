import type { MouseEvent } from "react";
import type { MenuItem } from "../overlays/Menu";
import type { Column } from "./table-types";
import { Ellipsis } from "lucide-react";
import { IconButton } from "../buttons/IconButton";
import { Checkbox } from "../forms/Checkbox";
import { Menu } from "../overlays/Menu";
import { AdminLink } from "../provider/AdminLink";
import { cn } from "../theme/class-names";

interface DataTableCardProps<TRow> {
  row: TRow;
  columns: readonly Column<TRow>[];
  selectable: boolean;
  selected: boolean;
  onSelectedChange: (selected: boolean) => void;
  actions?: readonly MenuItem[];
  href?: string;
  tone?: "highlight" | "muted";
  onClick?: (event: MouseEvent<HTMLDivElement>) => void;
}

// One table row as a card, for phones.
export function DataTableCard<TRow>({
  row,
  columns,
  selectable,
  selected,
  onSelectedChange,
  actions,
  href,
  tone,
  onClick,
}: DataTableCardProps<TRow>) {
  const shown = columns.filter((column) => column.mobile !== "hidden");
  const title = shown.find((column) => column.mobile === "title") ?? shown[0];
  const meta = shown.filter((column) => column.mobile === "meta" && column !== title);
  const rest = shown.filter((column) => column !== title && column.mobile !== "meta");

  return (
    <div
      onClick={href ? onClick : undefined}
      className={cn(
        "flex gap-3 px-4 py-3.5",
        selected ? "bg-accent-soft" : tone === "highlight" ? "bg-accent-soft/60" : null,
        tone === "muted" && "text-fg-subtle [&_dd]:line-through",
        href && "cursor-pointer",
      )}
    >
      {selectable ? (
        <div className="pt-0.5">
          <Checkbox aria-label="Select row" checked={selected} onCheckedChange={onSelectedChange} />
        </div>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-start justify-between gap-3">
          <div className={cn("min-w-0 font-medium", title?.mono && "font-mono", tone === "muted" && "line-through")}>
            {title ? (
              href ? (
                <AdminLink href={href} data-row-link>
                  {title.cell(row)}
                </AdminLink>
              ) : (
                title.cell(row)
              )
            ) : null}
          </div>
          {meta.length ? (
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
              {meta.map((column) => (
                <span key={column.id} className={cn(column.mono && "font-mono tabular-nums")}>
                  {column.cell(row)}
                </span>
              ))}
            </div>
          ) : null}
        </div>
        {rest.length ? (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
            {rest.map((column) => (
              <div key={column.id} className="flex min-w-0 flex-col">
                <dt className="text-fg-subtle text-xs">{column.label ?? column.header}</dt>
                <dd className={cn("min-w-0 truncate", column.mono && "font-mono tabular-nums")}>
                  {column.cell(row)}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
      {actions ? (
        <div className="-mt-1 -mr-2">
          <Menu trigger={<IconButton icon={Ellipsis} label="Row actions" size="sm" />} items={actions} />
        </div>
      ) : null}
    </div>
  );
}
