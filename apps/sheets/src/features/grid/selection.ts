import type { Area } from "~/features/formulas/address";
import {
  MAX_COLS,
  MAX_ROWS,
  parseCellName,
} from "~/features/formulas/address";
import { shiftFormula } from "~/features/formulas/refs";

export type Pos = { row: number; col: number };
// The anchor is the active cell. Shift with arrows or a click moves only the focus.
export type Selection = { anchor: Pos; focus: Pos };
export type GridCell = { input: string; bold: boolean };
export type CellChange = {
  row: number;
  col: number;
  input: string;
  bold: boolean;
};

export const START: Selection = {
  anchor: { row: 0, col: 0 },
  focus: { row: 0, col: 0 },
};

export function areaOf(selection: Selection): Area {
  return {
    top: Math.min(selection.anchor.row, selection.focus.row),
    bottom: Math.max(selection.anchor.row, selection.focus.row),
    left: Math.min(selection.anchor.col, selection.focus.col),
    right: Math.max(selection.anchor.col, selection.focus.col),
  };
}

export function clampPos(pos: Pos): Pos {
  return {
    row: Math.max(0, Math.min(MAX_ROWS - 1, pos.row)),
    col: Math.max(0, Math.min(MAX_COLS - 1, pos.col)),
  };
}

export function cellsIn(area: Area) {
  const out: Pos[] = [];
  for (let row = area.top; row <= area.bottom; row++) {
    for (let col = area.left; col <= area.right; col++) out.push({ row, col });
  }
  return out;
}

/**
 * Ctrl+arrow, like other spreadsheets: inside a block of filled cells it goes to the block's end,
 * from an empty cell or a block's end it goes to the next filled cell, else to the edge.
 */
export function jump(
  from: Pos,
  dr: number,
  dc: number,
  has: (row: number, col: number) => boolean,
  last: Pos,
): Pos {
  const step = (pos: Pos) => clampPos({ row: pos.row + dr, col: pos.col + dc });
  const atEdge = (pos: Pos) =>
    (dr < 0 && pos.row === 0) ||
    (dc < 0 && pos.col === 0) ||
    (dr > 0 && pos.row >= last.row) ||
    (dc > 0 && pos.col >= last.col);
  let pos = from;
  if (atEdge(pos)) return pos;
  const next = step(pos);
  if (has(pos.row, pos.col) && has(next.row, next.col)) {
    pos = next;
    while (!atEdge(pos) && has(step(pos).row, step(pos).col)) pos = step(pos);
    return pos;
  }
  pos = next;
  while (!atEdge(pos) && !has(pos.row, pos.col)) pos = step(pos);
  return pos;
}

/** Ctrl+D and Ctrl+R: copy the first row (or column) of the area into the rest, with references moved. */
export function fill(
  area: Area,
  axis: "down" | "right",
  get: (row: number, col: number) => GridCell | undefined,
) {
  const changes: CellChange[] = [];
  const down = axis === "down";
  // A one-line area copies the line before it, like other spreadsheets.
  const single = down ? area.top === area.bottom : area.left === area.right;
  const sourceIndex = single
    ? down
      ? area.top - 1
      : area.left - 1
    : down
      ? area.top
      : area.left;
  if (sourceIndex < 0) return changes;
  for (const pos of cellsIn(area)) {
    const index = down ? pos.row : pos.col;
    if (index === sourceIndex) continue;
    const source = down
      ? { row: sourceIndex, col: pos.col }
      : { row: pos.row, col: sourceIndex };
    const cell = get(source.row, source.col);
    changes.push({
      ...pos,
      input: cell
        ? shiftFormula(cell.input, pos.row - source.row, pos.col - source.col)
        : "",
      bold: cell?.bold ?? false,
    });
  }
  return changes;
}

/**
 * Where a click on a cell puts its address in the formula being typed, or null when the click ends
 * the edit. Like other spreadsheets, a click picks only after an operator or a just-picked reference,
 * which it replaces.
 */
export function pickAt(text: string, picked: number | null) {
  if (!text.startsWith("=")) return null;
  if (picked !== null && parseCellName(text.slice(picked))) return picked;
  return /[=(,;:+\-*/^&<>]\s*$/.test(text) ? text.length : null;
}

export type Copied = {
  text: string;
  origin: Pos;
  cells: (GridCell | undefined)[][];
};

/**
 * The changes of a paste at the target area. A block copied in Sheets keeps its formulas, moved by
 * the distance; text from elsewhere is typed in as is. A single cell fills the whole target area.
 */
export function pasteChanges(
  target: Area,
  rows: (GridCell | undefined)[][],
  origin: Pos | null,
) {
  const height = rows.length;
  const width = Math.max(0, ...rows.map((line) => line.length));
  if (!height || !width) return [];
  const tile = height === 1 && width === 1;
  const bottom = tile ? target.bottom : target.top + height - 1;
  const right = tile ? target.right : target.left + width - 1;
  const changes: CellChange[] = [];
  for (let row = target.top; row <= Math.min(bottom, MAX_ROWS - 1); row++) {
    for (let col = target.left; col <= Math.min(right, MAX_COLS - 1); col++) {
      const r = tile ? 0 : row - target.top;
      const c = tile ? 0 : col - target.left;
      const cell = rows[r]?.[c];
      const input = cell?.input ?? "";
      const moved = origin
        ? shiftFormula(input, row - (origin.row + r), col - (origin.col + c))
        : input;
      changes.push({ row, col, input: moved, bold: cell?.bold ?? false });
    }
  }
  return changes;
}
