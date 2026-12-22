import type { Tab, Workbook } from "~/features/book/model";
import type { Edit } from "~/features/formulas/refs";
import type { CellChange, GridCell } from "~/features/grid/selection";
import { newId } from "~/features/book/model";
import {
  cellKey,
  keyCol,
  keyRow,
  MAX_COLS,
  MAX_ROWS,
} from "~/features/formulas/address";
import { adjustForEdit, renameTabRefs } from "~/features/formulas/refs";
import { isFormula } from "~/features/formulas/values";
import { formatOf, isPlain } from "~/features/workbooks/format";

// Edits of a sheet on the phone. They follow the web server's rules (apps/sheets workbooks/server/service.ts),
// so a sheet looks the same after the whole-sheet sync.

const MAX_TABS = 50;

function withTab(book: Workbook, index: number, tab: Tab): Workbook {
  return { ...book, tabs: book.tabs.map((t, i) => (i === index ? tab : t)) };
}

/** Writes cells. A cell without text and format is removed, as on the server. */
export function setCells(
  book: Workbook,
  index: number,
  changes: CellChange[],
): Workbook {
  const tab = book.tabs[index];
  if (!tab || !changes.length) return book;
  const cells = new Map(tab.cells);
  for (const change of changes) {
    const cell: GridCell = { input: change.input, ...formatOf(change) };
    const key = cellKey(change.row, change.col);
    if (cell.input === "" && isPlain(cell)) cells.delete(key);
    else cells.set(key, cell);
  }
  return withTab(book, index, { ...tab, cells });
}

/** Rewrites every formula of the sheet. `rewrite` gets the formula and whether it sits in the edited tab. */
function rewriteFormulas(
  book: Workbook,
  rewrite: (input: string, tabIndex: number) => string,
): Workbook {
  return {
    ...book,
    tabs: book.tabs.map((tab, tabIndex) => {
      let cells: Map<number, GridCell> | null = null;
      for (const [key, cell] of tab.cells) {
        if (!isFormula(cell.input)) continue;
        const input = rewrite(cell.input, tabIndex);
        if (input === cell.input) continue;
        cells ??= new Map(tab.cells);
        cells.set(key, { ...cell, input });
      }
      return cells ? { ...tab, cells } : tab;
    }),
  };
}

/** Inserts (count > 0) or deletes (count < 0) rows or columns, and keeps formulas pointing at the same cells. */
export function editLines(book: Workbook, index: number, edit: Edit): Workbook {
  const tab = book.tabs[index];
  if (!tab || edit.count === 0) return book;
  const limit = edit.axis === "row" ? MAX_ROWS : MAX_COLS;
  const cells = new Map<number, GridCell>();
  for (const [key, cell] of tab.cells) {
    let row = keyRow(key);
    let col = keyCol(key);
    const line = edit.axis === "row" ? row : col;
    let moved = line;
    if (edit.count < 0) {
      if (line >= edit.at && line < edit.at - edit.count) continue;
      if (line >= edit.at - edit.count) moved = line + edit.count;
    } else if (line >= edit.at) moved = line + edit.count;
    if (moved >= limit) continue;
    if (edit.axis === "row") row = moved;
    else col = moved;
    cells.set(cellKey(row, col), cell);
  }
  let colWidths = tab.colWidths;
  if (edit.axis === "col") {
    colWidths = {};
    for (const [key, width] of Object.entries(tab.colWidths)) {
      const col = Number(key);
      if (col < edit.at) colWidths[key] = width;
      else if (edit.count > 0) colWidths[String(col + edit.count)] = width;
      else if (col >= edit.at - edit.count)
        colWidths[String(col + edit.count)] = width;
    }
  }
  const moved = withTab(book, index, { ...tab, cells, colWidths });
  return rewriteFormulas(moved, (input, owner) =>
    adjustForEdit(input, edit, tab.name, owner === index),
  );
}

function nameTaken(book: Workbook, name: string, except: number) {
  const lower = name.toLowerCase();
  return book.tabs.some(
    (tab, i) => i !== except && tab.name.toLowerCase() === lower,
  );
}

/** Renames a tab. Formulas that name it keep pointing at it. Returns an error message instead when it cannot. */
export function renameTab(
  book: Workbook,
  index: number,
  name: string,
): Workbook | string {
  const tab = book.tabs[index];
  const wanted = name.trim();
  if (!tab) return "This tab is gone.";
  if (!wanted) return "Give the tab a name.";
  if (wanted.length > 80) return "Use at most 80 characters.";
  if (nameTaken(book, wanted, index)) return `A tab named "${wanted}" exists.`;
  if (wanted === tab.name) return book;
  const renamed = withTab(book, index, { ...tab, name: wanted });
  return rewriteFormulas(renamed, (input) =>
    renameTabRefs(input, tab.name, wanted),
  );
}

/** Adds an empty tab at the end, named Sheet2, Sheet3… Returns the book unchanged at the tab limit. */
export function addTab(book: Workbook, id = newId()): Workbook {
  if (book.tabs.length >= MAX_TABS) return book;
  let n = book.tabs.length + 1;
  while (nameTaken(book, `Sheet${n}`, -1)) n++;
  return {
    ...book,
    tabs: [
      ...book.tabs,
      { id, name: `Sheet${n}`, colWidths: {}, cells: new Map() },
    ],
  };
}

/** Deletes a tab. A sheet keeps at least one. */
export function deleteTab(book: Workbook, index: number): Workbook {
  if (book.tabs.length <= 1 || !book.tabs[index]) return book;
  return { ...book, tabs: book.tabs.filter((_, i) => i !== index) };
}

export function moveTab(book: Workbook, from: number, to: number): Workbook {
  const tab = book.tabs[from];
  if (!tab) return book;
  const rest = book.tabs.filter((_, i) => i !== from);
  const at = Math.max(0, Math.min(to, rest.length));
  return { ...book, tabs: [...rest.slice(0, at), tab, ...rest.slice(at)] };
}

export function setTitle(book: Workbook, title: string): Workbook {
  return { ...book, title: title.slice(0, 200) };
}
