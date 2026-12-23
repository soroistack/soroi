import type { GridCell } from "~/features/grid/selection";
import type { CellFormat } from "~/features/workbooks/format";
import { randomUUID } from "expo-crypto";
import { cellKey, keyCol, keyRow } from "~/features/formulas/address";
import { formatOf, isPlain } from "~/features/workbooks/format";

export type Tab = {
  id: string;
  name: string;
  colWidths: Record<string, number>;
  // Only cells with text or a format, keyed by cellKey.
  cells: Map<number, GridCell>;
};

/**
 * A sheet as the phone keeps it. `rev` counts the phone's edits, so a sync can tell whether the
 * sheet changed while it talked to the server. `sync.base` is the server `updatedAt` the phone last
 * saw, null for a sheet the server does not have yet.
 */
export type Workbook = {
  id: string;
  title: string;
  tabs: Tab[];
  updated: number;
  rev: number;
  sync: { base: string | null; dirty: boolean };
  shareId: string | null;
};

/** A cell as the server sends and takes it. */
export type ServerCell = {
  row: number;
  col: number;
  input: string;
} & Partial<CellFormat>;

export type ServerTab = {
  id: string;
  name: string;
  colWidths: Record<string, number>;
  cells: ServerCell[];
};

export type ServerWorkbook = {
  id: string;
  title: string;
  shareId: string | null;
  updatedAt: string;
  tabs: ServerTab[];
};

export const DEFAULT_TITLE = "Untitled sheet";

export function newId() {
  return randomUUID();
}

export function cellsOf(list: ServerCell[]) {
  const cells = new Map<number, GridCell>();
  for (const item of list) {
    const cell = { input: item.input, ...formatOf(item) };
    if (cell.input !== "" || !isPlain(cell))
      cells.set(cellKey(item.row, item.col), cell);
  }
  return cells;
}

/** The cells in the server's shape. Plain format fields stay out, as the desktop app sends them. */
export function cellList(cells: Map<number, GridCell>): ServerCell[] {
  return [...cells.entries()]
    .sort(([a], [b]) => a - b)
    .map(([key, cell]) => {
      const out: ServerCell = {
        row: keyRow(key),
        col: keyCol(key),
        input: cell.input,
        bold: cell.bold,
      };
      if (cell.italic) out.italic = true;
      if (cell.align) out.align = cell.align;
      if (cell.numberFormat) out.numberFormat = cell.numberFormat;
      if (cell.fill) out.fill = cell.fill;
      return out;
    });
}

/** The server's copy as a sheet on the phone, already in sync. */
export function fromServer(data: ServerWorkbook): Workbook {
  const updated = Date.parse(data.updatedAt);
  return {
    id: data.id,
    title: data.title,
    shareId: data.shareId,
    updated: Number.isNaN(updated) ? Date.now() : updated,
    rev: 0,
    sync: { base: data.updatedAt, dirty: false },
    tabs: data.tabs.map((tab) => ({
      id: tab.id,
      name: tab.name,
      colWidths: tab.colWidths,
      cells: cellsOf(tab.cells),
    })),
  };
}

export function newWorkbook(): Workbook {
  return {
    id: newId(),
    title: DEFAULT_TITLE,
    tabs: [{ id: newId(), name: "Sheet1", colWidths: {}, cells: new Map() }],
    updated: Date.now(),
    rev: 0,
    sync: { base: null, dirty: true },
    shareId: null,
  };
}

/** The local copy of a sheet both sides changed. It goes on as a new sheet; the server copy keeps the id. */
export function conflictCopy(book: Workbook): Workbook {
  return {
    ...book,
    id: newId(),
    title: `${book.title} (this phone)`,
    tabs: book.tabs.map((tab) => ({ ...tab, id: newId() })),
    updated: Date.now(),
    sync: { base: null, dirty: true },
    shareId: null,
  };
}

type StoredWorkbook = Omit<Workbook, "tabs"> & { tabs: ServerTab[] };

export function toStored(book: Workbook): StoredWorkbook {
  return {
    ...book,
    tabs: book.tabs.map((tab) => ({ ...tab, cells: cellList(tab.cells) })),
  };
}

export function fromStored(stored: StoredWorkbook): Workbook {
  return {
    ...stored,
    tabs: stored.tabs.map((tab) => ({ ...tab, cells: cellsOf(tab.cells) })),
  };
}
