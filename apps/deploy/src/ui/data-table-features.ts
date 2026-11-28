import type { RowData } from "@tanstack/react-table";
import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_datetime,
  sortFn_text,
  tableFeatures,
} from "@tanstack/react-table";

interface DataTableColumnMeta {
  align?: "start" | "end";
  // Monospace cell for IDs, IPs, prices and metrics.
  mono?: boolean;
  // Hides the column below the `sm` breakpoint.
  hideOnMobile?: boolean;
}

// Type-only slot. It types `columnDef.meta` for every DataTable column.
const columnMeta: DataTableColumnMeta = {};

export const dataTableFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    basic: sortFn_basic,
    datetime: sortFn_datetime,
    text: sortFn_text,
  },
  columnMeta,
});

export type DataTableFeatures = typeof dataTableFeatures;

// Call at module scope so the column array stays stable between renders.
export function createDataTableColumns<TData extends RowData>() {
  return createColumnHelper<DataTableFeatures, TData>();
}
