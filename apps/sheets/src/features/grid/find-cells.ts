import type { Value } from "~/features/formulas/values";
import type { GridCell, Pos } from "~/features/grid/selection";
import { cellKey, keyCol, keyRow } from "~/features/formulas/address";
import { shownOf } from "~/features/grid/geometry";

/** Cells whose shown text holds the query, any case, row by row. */
export function findCells(
  cells: ReadonlyMap<number, GridCell>,
  values: ReadonlyMap<number, Value>,
  query: string,
): Pos[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  const keys: number[] = [];
  for (const [key, cell] of cells) {
    const text = shownOf(values.get(key) ?? null, cell).text.toLowerCase();
    if (text.includes(needle)) keys.push(key);
  }
  return keys
    .sort((a, b) => a - b)
    .map((key) => ({ row: keyRow(key), col: keyCol(key) }));
}

/** The match after `from`, or before it with step -1. Wraps around at the ends. */
export function stepMatch(matches: Pos[], from: Pos, step: 1 | -1) {
  if (matches.length === 0) return null;
  const at = cellKey(from.row, from.col);
  const keys = matches.map((m) => cellKey(m.row, m.col));
  if (step === 1) {
    const next = keys.findIndex((key) => key > at);
    return matches[next === -1 ? 0 : next]!;
  }
  let before = matches.length - 1;
  for (let i = keys.length - 1; i >= 0; i--) {
    if (keys[i]! < at) {
      before = i;
      break;
    }
  }
  return matches[before]!;
}
