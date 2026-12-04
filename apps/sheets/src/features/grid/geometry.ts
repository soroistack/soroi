import type { Value } from "~/features/formulas/values";
import { displayValue, isError } from "~/features/formulas/values";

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
  align: "left" | "right" | "center";
  error: boolean;
  bold: boolean;
};

// Numbers sit on the right, TRUE/FALSE and errors in the middle, text on the left.
export function shownOf(value: Value, bold: boolean): Shown {
  const text = displayValue(value);
  if (typeof value === "number")
    return { text, align: "right", error: false, bold };
  if (typeof value === "boolean" || isError(value))
    return { text, align: "center", error: isError(value), bold };
  return { text, align: "left", error: false, bold };
}
