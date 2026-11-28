import type { MouseEvent, ReactNode } from "react";
import type { MenuItem } from "../overlays/Menu";
import type {
  BulkAction,
  ClientPagination,
  Column,
  RowGrouping,
  ServerPagination,
  SortState,
} from "./table-types";
import { Fragment, useState } from "react";
import { Ellipsis } from "lucide-react";
import { IconButton } from "../buttons/IconButton";
import { Skeleton } from "../feedback/Skeleton";
import { Checkbox } from "../forms/Checkbox";
import { Menu } from "../overlays/Menu";
import { AdminLink } from "../provider/AdminLink";
import { cn } from "../theme/class-names";
import { BulkActionBar } from "./BulkActionBar";
import { ColumnToggle } from "./ColumnToggle";
import { DataTableCard } from "./DataTableCard";
import { SortHeader } from "./SortHeader";
import { TablePagination } from "./TablePagination";
import { sortRows } from "./sort-rows";

interface DataTableProps<TRow> {
  columns: readonly Column<TRow>[];
  rows: readonly TRow[];
  getRowId: (row: TRow) => string;
  // Search, filters and view switches above the table. The column toggle goes at its right end.
  toolbar?: ReactNode;
  columnToggle?: boolean;
  // "card" has its own border. "plain" sits inside a <Card flush>.
  variant?: "card" | "plain";

  // Controlled sort. Leave out to sort on the client with column.sortValue.
  sort?: SortState | null;
  onSortChange?: (sort: SortState | null) => void;
  defaultSort?: SortState;

  // Shows checkboxes. Bulk actions appear in a bar while rows are selected.
  bulkActions?: readonly BulkAction[];
  selectedIds?: string[];
  onSelectedIdsChange?: (ids: string[]) => void;

  // The "…" menu at the end of each row.
  rowActions?: (row: TRow) => readonly MenuItem[];
  // Makes the whole row open this link. The first cell holds the real <a>.
  rowHref?: (row: TRow) => string;
  // "highlight" tints a row, e.g. the next booking. "muted" fades it, e.g. cancelled.
  rowTone?: (row: TRow) => "highlight" | "muted" | undefined;
  grouping?: RowGrouping<TRow>;
  pagination?: ServerPagination | ClientPagination;

  loading?: boolean;
  empty?: ReactNode;
  caption?: string;
  className?: string;
}

const hideBelowClasses = {
  lg: "max-lg:hidden",
  xl: "max-xl:hidden",
} as const;

function columnLabel<TRow>(column: Column<TRow>) {
  return column.label ?? (typeof column.header === "string" ? column.header : column.id);
}

// Lets a click anywhere on the row follow the row's link, but not clicks on controls inside it.
function followRowLink(event: MouseEvent<HTMLElement>) {
  const target = event.target as HTMLElement;
  if (target.closest("a,button,input,label,[role=menuitem],[role=checkbox]")) {
    return;
  }
  event.currentTarget.querySelector<HTMLAnchorElement>("a[data-row-link]")?.click();
}

export function DataTable<TRow>({
  columns,
  rows,
  getRowId,
  toolbar,
  columnToggle,
  variant = "card",
  sort: controlledSort,
  onSortChange,
  defaultSort,
  bulkActions,
  selectedIds: controlledSelected,
  onSelectedIdsChange,
  rowActions,
  rowHref,
  rowTone,
  grouping,
  pagination,
  loading,
  empty,
  caption,
  className,
}: DataTableProps<TRow>) {
  const [innerSort, setInnerSort] = useState<SortState | null>(defaultSort ?? null);
  const [innerSelected, setInnerSelected] = useState<string[]>([]);
  const [innerPage, setInnerPage] = useState(0);
  const [hidden, setHidden] = useState(
    () => new Set(columns.filter((column) => column.defaultHidden).map((column) => column.id)),
  );

  const sort = controlledSort !== undefined ? controlledSort : innerSort;
  const selected = controlledSelected ?? innerSelected;
  const selectable = Boolean(bulkActions?.length);

  function setSort(next: SortState | null) {
    setInnerSort(next);
    onSortChange?.(next);
  }
  function setSelected(next: string[]) {
    setInnerSelected(next);
    onSelectedIdsChange?.(next);
  }
  function setRowSelected(id: string, checked: boolean) {
    setSelected(checked ? [...selected, id] : selected.filter((item) => item !== id));
  }

  const visibleColumns = columns.filter((column) => !hidden.has(column.id));
  const serverSorted = controlledSort !== undefined && !columns.some((c) => c.sortValue);
  const sorted = serverSorted ? rows : sortRows(rows, columns, sort);

  const isServerPaged = pagination && "total" in pagination;
  const page = isServerPaged ? pagination.page : innerPage;
  const pageRows =
    pagination && !isServerPaged
      ? sorted.slice(page * pagination.pageSize, (page + 1) * pagination.pageSize)
      : sorted;

  const pageIds = pageRows.map(getRowId);
  const selectedOnPage = pageIds.filter((id) => selected.includes(id));
  const allOnPage = pageIds.length > 0 && selectedOnPage.length === pageIds.length;

  const groups: { key: string; rows: TRow[] }[] = [];
  for (const row of pageRows) {
    const key = grouping ? grouping.key(row) : "";
    const group = groups.find((item) => item.key === key);
    if (group) group.rows.push(row);
    else groups.push({ key, rows: [row] });
  }

  const columnCount =
    visibleColumns.length + (selectable ? 1 : 0) + (rowActions ? 1 : 0);
  const isEmpty = !loading && pageRows.length === 0;
  const emptyContent = empty ?? (
    <p className="text-fg-muted px-5 py-12 text-center">Nothing here yet.</p>
  );

  function toggleSort(column: Column<TRow>) {
    if (sort?.columnId !== column.id) {
      setSort({ columnId: column.id, direction: "asc" });
    } else if (sort.direction === "asc") {
      setSort({ columnId: column.id, direction: "desc" });
    } else {
      setSort(null);
    }
  }

  function renderRow(row: TRow) {
    const id = getRowId(row);
    const isSelected = selected.includes(id);
    const tone = rowTone?.(row);
    const href = rowHref?.(row);

    return (
      <tr
        key={id}
        onClick={href ? followRowLink : undefined}
        aria-selected={selectable ? isSelected : undefined}
        className={cn(
          "border-line group border-b transition-colors last:border-b-0",
          isSelected
            ? "bg-accent-soft"
            : tone === "highlight"
              ? "bg-accent-soft/60"
              : "hover:bg-hover",
          tone === "muted" && "text-fg-subtle [&_td]:line-through",
          href && "cursor-pointer",
        )}
      >
        {selectable ? (
          <td className="w-12 pl-4">
            <Checkbox
              aria-label="Select row"
              checked={isSelected}
              onCheckedChange={(checked) => setRowSelected(id, checked)}
            />
          </td>
        ) : null}
        {visibleColumns.map((column, index) => {
          const content = column.cell(row);
          return (
            <td
              key={column.id}
              className={cn(
                "h-14 px-4 align-middle",
                !selectable && index === 0 && "pl-5",
                column.align === "end" && "text-right",
                column.mono && "text-code font-mono tabular-nums",
                column.hideBelow && hideBelowClasses[column.hideBelow],
                column.className,
              )}
            >
              {href && index === 0 ? (
                <AdminLink href={href} className="outline-offset-4" data-row-link>
                  {content}
                </AdminLink>
              ) : (
                content
              )}
            </td>
          );
        })}
        {rowActions ? (
          <td className="w-12 pr-3 text-right">
            <Menu
              trigger={<IconButton icon={Ellipsis} label="Row actions" size="sm" />}
              items={rowActions(row)}
            />
          </td>
        ) : null}
      </tr>
    );
  }

  return (
    <div className={cn("flex min-w-0 flex-col gap-4", className)}>
      {toolbar || columnToggle ? (
        <div className="flex flex-wrap items-center gap-2">
          {toolbar}
          {columnToggle ? (
            <div className="ml-auto max-md:hidden">
              <ColumnToggle
                columns={columns
                  .filter((column) => column.hideable !== false)
                  .map((column) => ({ id: column.id, label: columnLabel(column) }))}
                hidden={hidden}
                onToggle={(columnId) =>
                  setHidden((current) => {
                    const next = new Set(current);
                    if (next.has(columnId)) next.delete(columnId);
                    else next.add(columnId);
                    return next;
                  })
                }
              />
            </div>
          ) : null}
        </div>
      ) : null}

      <div
        className={cn(
          "min-w-0",
          variant === "card" && "border-line bg-surface rounded-card overflow-hidden border",
        )}
      >
        <div className="overflow-x-auto [scrollbar-width:thin] max-md:hidden">
          <table className="w-full border-collapse text-left text-sm">
            {caption ? <caption className="sr-only">{caption}</caption> : null}
            <thead>
              <tr className="border-line bg-hover text-fg-muted border-b">
                {selectable ? (
                  <th scope="col" className="w-12 pl-4">
                    <Checkbox
                      aria-label="Select all on this page"
                      checked={allOnPage}
                      indeterminate={selectedOnPage.length > 0 && !allOnPage}
                      onCheckedChange={(checked) =>
                        setSelected(
                          checked
                            ? Array.from(new Set([...selected, ...pageIds]))
                            : selected.filter((id) => !pageIds.includes(id)),
                        )
                      }
                    />
                  </th>
                ) : null}
                {visibleColumns.map((column, index) => {
                  const direction = sort?.columnId === column.id ? sort.direction : null;
                  const canSort = Boolean(column.sortValue || column.sortable);
                  return (
                    <th
                      key={column.id}
                      scope="col"
                      aria-sort={
                        direction === "asc"
                          ? "ascending"
                          : direction === "desc"
                            ? "descending"
                            : undefined
                      }
                      className={cn(
                        "h-10 px-4 text-xs font-normal whitespace-nowrap",
                        !selectable && index === 0 && "pl-5",
                        column.align === "end" && "text-right",
                        column.hideBelow && hideBelowClasses[column.hideBelow],
                      )}
                    >
                      {canSort ? (
                        <SortHeader
                          direction={direction}
                          align={column.align}
                          onClick={() => toggleSort(column)}
                        >
                          {column.header}
                        </SortHeader>
                      ) : (
                        column.header
                      )}
                    </th>
                  );
                })}
                {rowActions ? (
                  <th scope="col" className="w-12">
                    <span className="sr-only">Actions</span>
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {loading
                ? Array.from({ length: 5 }, (_, index) => (
                    <tr key={index} className="border-line border-b last:border-b-0">
                      <td colSpan={columnCount} className="h-14 px-5">
                        <Skeleton className="h-4 w-full max-w-md" />
                      </td>
                    </tr>
                  ))
                : groups.map((group) => (
                    <Fragment key={group.key}>
                      {grouping ? (
                        <tr className="border-line bg-canvas border-b">
                          <th
                            scope="colgroup"
                            colSpan={columnCount}
                            className="h-10 px-5 text-left text-sm font-medium"
                          >
                            {grouping.header(group.key, group.rows)}
                          </th>
                        </tr>
                      ) : null}
                      {group.rows.map(renderRow)}
                    </Fragment>
                  ))}
              {isEmpty ? (
                <tr>
                  <td colSpan={columnCount}>{emptyContent}</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        <div className="md:hidden">
          {loading ? (
            <div className="flex flex-col gap-3 p-4">
              {Array.from({ length: 4 }, (_, index) => (
                <Skeleton key={index} className="h-14 w-full" />
              ))}
            </div>
          ) : (
            groups.map((group) => (
              <div key={group.key}>
                {grouping ? (
                  <div className="border-line bg-canvas border-b px-4 py-2.5 text-sm font-medium">
                    {grouping.header(group.key, group.rows)}
                  </div>
                ) : null}
                <div className="divide-line divide-y border-line border-b last:border-b-0">
                  {group.rows.map((row) => {
                    const id = getRowId(row);
                    return (
                      <DataTableCard
                        key={id}
                        row={row}
                        columns={visibleColumns}
                        selectable={selectable}
                        selected={selected.includes(id)}
                        onSelectedChange={(checked) => setRowSelected(id, checked)}
                        actions={rowActions?.(row)}
                        href={rowHref?.(row)}
                        tone={rowTone?.(row)}
                        onClick={followRowLink}
                      />
                    );
                  })}
                </div>
              </div>
            ))
          )}
          {isEmpty ? emptyContent : null}
        </div>

        {pagination ? (
          <TablePagination
            page={page}
            pageSize={pagination.pageSize}
            total={isServerPaged ? pagination.total : sorted.length}
            onPageChange={isServerPaged ? pagination.onPageChange : setInnerPage}
          />
        ) : null}
      </div>

      {bulkActions && selected.length > 0 ? (
        <BulkActionBar
          selectedIds={selected}
          actions={bulkActions}
          onClear={() => setSelected([])}
        />
      ) : null}
    </div>
  );
}
