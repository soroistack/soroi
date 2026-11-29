import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export type SortValue = string | number | Date | null | undefined;

export interface Column<TRow> {
  id: string;
  header: ReactNode;
  // Name in the column toggle when the header is not plain text.
  label?: string;
  cell: (row: TRow) => ReactNode;
  // Makes the column sortable on the client.
  sortValue?: (row: TRow) => SortValue;
  // Makes the column sortable on the server. Handle onSortChange yourself.
  sortable?: boolean;
  align?: "start" | "end";
  // Monospace, tabular numbers: IDs, codes, prices.
  mono?: boolean;
  // Hides the table column below this breakpoint (md and up only; phones use cards).
  hideBelow?: "lg" | "xl";
  // On phones each row is a card. The first column is its title by default.
  // "title" picks the title column, "meta" shows the cell next to the title, "hidden" leaves it out.
  mobile?: "title" | "meta" | "hidden";
  // Starts hidden. The person can show it in the column toggle.
  defaultHidden?: boolean;
  // false keeps the column out of the column toggle.
  hideable?: boolean;
  className?: string;
}

export interface SortState {
  columnId: string;
  direction: "asc" | "desc";
}

export interface BulkAction {
  label: string;
  icon?: LucideIcon;
  onClick: (ids: string[]) => void;
  tone?: "default" | "primary" | "danger";
}

export interface ServerPagination {
  // Zero-based.
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
}

export interface ClientPagination {
  pageSize: number;
}

export interface RowGrouping<TRow> {
  // Rows with the same key sit under one header, in the order the keys first appear.
  key: (row: TRow) => string;
  header: (key: string, rows: TRow[]) => ReactNode;
}
