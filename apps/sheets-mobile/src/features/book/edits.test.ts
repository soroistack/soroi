import type { Workbook } from "~/features/book/model";
import { describe, expect, it, vi } from "vitest";
import {
  addTab,
  deleteTab,
  editLines,
  moveTab,
  renameTab,
  setCells,
} from "~/features/book/edits";
import { cellList, cellsOf } from "~/features/book/model";
import { PLAIN } from "~/features/workbooks/format";

vi.mock("expo-crypto", () => ({ randomUUID: () => crypto.randomUUID() }));

function book(tabs: Record<string, [number, number, string][]>): Workbook {
  return {
    id: "b",
    title: "Budget",
    updated: 0,
    rev: 0,
    sync: { base: null, dirty: false },
    shareId: null,
    tabs: Object.entries(tabs).map(([name, cells]) => ({
      id: name,
      name,
      colWidths: {},
      cells: cellsOf(cells.map(([row, col, input]) => ({ row, col, input }))),
    })),
  };
}

const inputs = (b: Workbook, tab = 0) =>
  cellList(b.tabs[tab]!.cells).map((c) => [c.row, c.col, c.input]);

describe("edits on the phone", () => {
  it("writes cells and drops empty plain ones", () => {
    const b = book({ Sheet1: [[0, 0, "1"]] });
    const next = setCells(b, 0, [
      { row: 0, col: 0, input: "", ...PLAIN },
      { row: 2, col: 1, input: "=A1", ...PLAIN },
      { row: 3, col: 1, input: "", ...PLAIN, bold: true },
    ]);
    expect(inputs(next)).toEqual([
      [2, 1, "=A1"],
      [3, 1, ""],
    ]);
  });

  it("inserts a row and moves references, also from other tabs", () => {
    const b = book({
      Sheet1: [
        [0, 0, "1"],
        [1, 0, "2"],
        [2, 0, "=SUM(A1:A2)"],
      ],
      Other: [[0, 0, "=Sheet1!A2"]],
    });
    const next = editLines(b, 0, { axis: "row", at: 1, count: 1 });
    expect(inputs(next)).toEqual([
      [0, 0, "1"],
      [2, 0, "2"],
      [3, 0, "=SUM(A1:A3)"],
    ]);
    expect(inputs(next, 1)).toEqual([[0, 0, "=Sheet1!A3"]]);
  });

  it("deletes a column, its cells and widths, like the server", () => {
    const b = book({
      Sheet1: [
        [0, 0, "a"],
        [0, 1, "b"],
        [0, 2, "=A1&C1"],
      ],
    });
    b.tabs[0]!.colWidths = { "1": 80, "2": 140 };
    const next = editLines(b, 0, { axis: "col", at: 1, count: -1 });
    expect(inputs(next)).toEqual([
      [0, 0, "a"],
      [0, 1, "=A1&B1"],
    ]);
    expect(next.tabs[0]!.colWidths).toEqual({ "1": 140 });
  });

  it("renames a tab and the formulas that name it", () => {
    const b = book({ Sheet1: [[0, 0, "=Data!B2*2"]], Data: [] });
    const next = renameTab(b, 1, "Prices");
    expect(typeof next).not.toBe("string");
    expect(inputs(next as Workbook)).toEqual([[0, 0, "=Prices!B2*2"]]);
    expect(renameTab(b, 1, "sheet1")).toBe('A tab named "sheet1" exists.');
    expect(renameTab(b, 1, " ")).toBe("Give the tab a name.");
  });

  it("adds, moves and deletes tabs, keeping at least one", () => {
    const b = addTab(book({ Sheet1: [], Sheet2: [] }), "new");
    expect(b.tabs.map((t) => t.name)).toEqual(["Sheet1", "Sheet2", "Sheet3"]);
    expect(moveTab(b, 2, 0).tabs.map((t) => t.id)).toEqual([
      "new",
      "Sheet1",
      "Sheet2",
    ]);
    const one = book({ Only: [] });
    expect(deleteTab(one, 0)).toBe(one);
    expect(deleteTab(b, 1).tabs.map((t) => t.name)).toEqual([
      "Sheet1",
      "Sheet3",
    ]);
  });
});
