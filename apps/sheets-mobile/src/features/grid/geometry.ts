import type { Value } from "~/features/formulas/values";
import type { Align, CellFormat, Fill } from "~/features/workbooks/format";
import { displayValue, isError } from "~/features/formulas/values";
import { formatNumberAs } from "~/features/workbooks/format";

// Sizes in pixels. Rows have one height, so the grid can draw only the rows in view.
export const ROW_H = 28;
export const HEAD_W = 48;
export const HEAD_H = 28;
export const DEFAULT_COL_W = 100;
export const MIN_COL_W = 32;

export function colWidth(widths: Record<string, number>, col: number) {
  return widths[String(col)] ?? DEFAULT_COL_W;
}

/** The left edge of every column, and the right edge of the last one at the end. */
export function colEdges(widths: Record<string, number>, count: number) {
  const edges = [0];
  for (let col = 0; col < count; col++)
    edges.push(edges[col]! + colWidth(widths, col));
  return edges;
}

export type Shown = {
  text: string;
  align: Align;
  error: boolean;
  bold: boolean;
  italic: boolean;
  fill: Fill | null;
};

// Numbers sit on the right, TRUE/FALSE and errors in the middle, text on the left, unless the cell
// sets its own alignment.
export function shownOf(value: Value, format: CellFormat): Shown {
  const number = typeof value === "number";
  const text =
    number && format.numberFormat
      ? formatNumberAs(value, format.numberFormat)
      : displayValue(value);
  const natural: Align = number
    ? "right"
    : typeof value === "boolean" || isError(value)
      ? "center"
      : "left";
  return {
    text,
    align: format.align ?? natural,
    error: isError(value),
    bold: format.bold,
    italic: format.italic,
    fill: format.fill,
  };
}
