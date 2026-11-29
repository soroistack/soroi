import type { Column, SortState, SortValue } from "./table-types";

const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

function compare(a: SortValue, b: SortValue) {
  // Empty values go last in both directions' natural order.
  if (a == null) return b == null ? 0 : 1;
  if (b == null) return -1;
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  if (typeof a === "number" && typeof b === "number") return a - b;
  return collator.compare(String(a), String(b));
}

export function sortRows<TRow>(
  rows: readonly TRow[],
  columns: readonly Column<TRow>[],
  sort: SortState | null,
) {
  const column = sort && columns.find((item) => item.id === sort.columnId);
  const sortValue = column?.sortValue;
  if (!sort || !sortValue) return rows;
  const sign = sort.direction === "asc" ? 1 : -1;
  return [...rows].sort(
    (a, b) => sign * compare(sortValue(a), sortValue(b)),
  );
}
