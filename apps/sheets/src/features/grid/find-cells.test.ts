import type { Value } from "~/features/formulas/values";
import type { GridCell } from "~/features/grid/selection";
import { describe, expect, it } from "vitest";
import { cellKey } from "~/features/formulas/address";
import { findCells, stepMatch } from "~/features/grid/find-cells";
import { PLAIN } from "~/features/workbooks/format";

function sheetOf(rows: [number, number, Value][]) {
  const cells = new Map<number, GridCell>();
  const values = new Map<number, Value>();
  for (const [row, col, value] of rows) {
    cells.set(cellKey(row, col), { ...PLAIN, input: String(value) });
    values.set(cellKey(row, col), value);
  }
  return { cells, values };
}

describe("findCells", () => {
  const { cells, values } = sheetOf([
    [5, 0, "Apple pie"],
    [0, 2, "apple"],
    [0, 1, "Pear"],
    [3, 3, 42],
  ]);

  it("finds shown text in any case, row by row", () => {
    expect(findCells(cells, values, "APPLE")).toEqual([
      { row: 0, col: 2 },
      { row: 5, col: 0 },
    ]);
    expect(findCells(cells, values, "42")).toEqual([{ row: 3, col: 3 }]);
  });

  it("finds nothing for an empty query", () => {
    expect(findCells(cells, values, "  ")).toEqual([]);
  });
});

describe("stepMatch", () => {
  const matches = [
    { row: 0, col: 2 },
    { row: 5, col: 0 },
  ];

  it("goes to the next match and wraps at the end", () => {
    expect(stepMatch(matches, { row: 0, col: 0 }, 1)).toEqual(matches[0]);
    expect(stepMatch(matches, { row: 0, col: 2 }, 1)).toEqual(matches[1]);
    expect(stepMatch(matches, { row: 9, col: 0 }, 1)).toEqual(matches[0]);
  });

  it("goes back and wraps at the start", () => {
    expect(stepMatch(matches, { row: 5, col: 0 }, -1)).toEqual(matches[0]);
    expect(stepMatch(matches, { row: 0, col: 0 }, -1)).toEqual(matches[1]);
  });

  it("gives null without matches", () => {
    expect(stepMatch([], { row: 0, col: 0 }, 1)).toBeNull();
  });
});
