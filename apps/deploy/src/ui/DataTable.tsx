import type { LinkProps } from "@tanstack/react-router";
import type { ColumnDef, RowData, SortingState } from "@tanstack/react-table";
import type { ReactNode } from "react";
import type { DataTableFeatures } from "~/ui/data-table-features";
import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useTable } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useT } from "~/features/i18n/use-t";
import { cn } from "~/ui/class-names";
import { dataTableFeatures } from "~/ui/data-table-features";
import { duration, ease, staggerDelay } from "~/ui/motion-presets";

interface DataTableProps<TData extends RowData> {
  // Build with createDataTableColumns<T>() at module scope.
  columns: readonly ColumnDef<DataTableFeatures, TData>[];
  data: readonly TData[];
  getRowId: (row: TData) => string;
  // Makes each row a link. The first cell holds the real <a> for keyboard and middle-click.
  rowLink?: (row: TData) => LinkProps;
  initialSorting?: SortingState;
  empty?: ReactNode;
  caption?: string;
  className?: string;
}

export function DataTable<TData extends RowData>({
  columns,
  data,
  getRowId,
  rowLink,
  initialSorting = [],
  empty,
  caption,
  className,
}: DataTableProps<TData>) {
  const t = useT();
  const navigate = useNavigate();
  const [sorting, setSorting] = useState<SortingState>(initialSorting);
  const table = useTable({
    features: dataTableFeatures,
    columns,
    data,
    getRowId: (row) => getRowId(row),
    state: { sorting },
    onSortingChange: setSorting,
  });
  const rows = table.getRowModel().rows;

  return (
    <div
      className={cn(
        "glass rounded-panel [scrollbar-width:thin] overflow-x-auto",
        className,
      )}
    >
      <table className="w-full border-collapse text-left text-sm">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead>
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id} className="border-line border-b">
              {group.headers.map((header) => {
                const meta = header.column.columnDef.meta;
                const sorted = header.column.getIsSorted();
                const canSort = header.column.getCanSort();
                const toggle = header.column.getToggleSortingHandler();

                return (
                  <th
                    key={header.id}
                    scope="col"
                    aria-sort={
                      sorted === "asc"
                        ? "ascending"
                        : sorted === "desc"
                          ? "descending"
                          : undefined
                    }
                    className={cn(
                      "text-fg-subtle h-10 px-4 text-xs font-medium whitespace-nowrap first:pl-5 last:pr-5",
                      meta?.align === "end" && "text-right",
                      meta?.hideOnMobile && "max-sm:hidden",
                    )}
                  >
                    {header.isPlaceholder ? null : canSort && toggle ? (
                      <button
                        type="button"
                        onClick={toggle}
                        className={cn(
                          "rounded-chip hover:text-fg -mx-1.5 inline-flex cursor-pointer items-center gap-1 px-1.5 py-1 transition-colors",
                          sorted && "text-fg",
                          meta?.align === "end" && "flex-row-reverse",
                        )}
                      >
                        <table.FlexRender header={header} />
                        {sorted === "asc" ? (
                          <ArrowUp className="text-ion size-3" />
                        ) : sorted === "desc" ? (
                          <ArrowDown className="text-ion size-3" />
                        ) : (
                          <ChevronsUpDown className="size-3 opacity-50" />
                        )}
                      </button>
                    ) : (
                      <table.FlexRender header={header} />
                    )}
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody>
          <AnimatePresence initial={true} mode="popLayout">
            {rows.map((row, index) => {
              const link = rowLink?.(row.original);

              return (
                <motion.tr
                  key={row.id}
                  layout="position"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    transition: {
                      duration: duration.base,
                      ease: ease.out,
                      delay: staggerDelay(index),
                    },
                  }}
                  exit={{ opacity: 0, transition: { duration: duration.fast } }}
                  onClick={
                    link
                      ? (event) => {
                          if (
                            event.defaultPrevented ||
                            event.metaKey ||
                            event.ctrlKey ||
                            event.shiftKey ||
                            (event.target as HTMLElement).closest(
                              "a,button,input,label,[role=menuitem]",
                            )
                          ) {
                            return;
                          }
                          void navigate(link);
                        }
                      : undefined
                  }
                  className={cn(
                    "group border-line hover:bg-raised/45 border-b transition-colors last:border-b-0",
                    link && "cursor-pointer",
                  )}
                >
                  {row.getAllCells().map((cell, cellIndex) => {
                    const meta = cell.column.columnDef.meta;
                    const content = <table.FlexRender cell={cell} />;

                    return (
                      <td
                        key={cell.id}
                        className={cn(
                          "text-fg h-12 px-4 align-middle first:pl-5 last:pr-5",
                          meta?.align === "end" && "text-right",
                          meta?.mono &&
                            "font-mono text-[0.8125rem] tabular-nums",
                          meta?.hideOnMobile && "max-sm:hidden",
                        )}
                      >
                        {link && cellIndex === 0 ? (
                          <Link
                            {...link}
                            className="rounded-chip group-hover:text-ion font-medium outline-offset-4 transition-colors"
                          >
                            {content}
                          </Link>
                        ) : (
                          content
                        )}
                      </td>
                    );
                  })}
                </motion.tr>
              );
            })}
          </AnimatePresence>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={table.getAllLeafColumns().length}
                className="text-fg-muted px-5 py-10 text-center"
              >
                {empty ?? t("ui.dataTable.nothingHereYet")}
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}
