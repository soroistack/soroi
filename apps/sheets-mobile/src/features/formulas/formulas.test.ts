import type { Edit } from "~/features/formulas/refs";
import { describe, expect, it } from "vitest";
import { cellKey, parseCellName } from "~/features/formulas/address";
import casesJson from "~/features/formulas/cases.json";
import { createEvaluator } from "~/features/formulas/evaluate";
import {
  adjustForEdit,
  renameTabRefs,
  shiftFormula,
} from "~/features/formulas/refs";
import { displayValue, formatNumber } from "~/features/formulas/values";

type Cases = {
  books: {
    name: string;
    tabs: Record<string, Record<string, string>>;
    expect: Record<string, string>;
  }[];
  shift: { input: string; rows: number; cols: number; out: string }[];
  edits: {
    input: string;
    axis: "row" | "col";
    at: number;
    count: number;
    out: string;
  }[];
  numbers: [number, string][];
};
const cases = casesJson as unknown as Cases;

function bookOf(tabs: Record<string, Record<string, string>>) {
  return {
    tabs: Object.entries(tabs).map(([name, cells]) => ({
      name,
      cells: new Map(
        Object.entries(cells).map(([address, input]) => {
          const at = parseCellName(address)!;
          return [cellKey(at.row, at.col), input] as const;
        }),
      ),
    })),
  };
}

describe("cases.json", () => {
  for (const book of cases.books) {
    it(book.name, () => {
      const evaluator = createEvaluator(bookOf(book.tabs));
      const shown = Object.fromEntries(
        Object.keys(book.expect).map((address) => {
          const at = parseCellName(address)!;
          return [address, displayValue(evaluator.value(0, at.row, at.col))];
        }),
      );
      expect(shown).toEqual(book.expect);
    });
  }

  it("shifts references", () => {
    for (const item of cases.shift) {
      expect(shiftFormula(item.input, item.rows, item.cols), item.input).toBe(
        item.out,
      );
    }
  });

  it("follows inserted and deleted rows and columns", () => {
    for (const item of cases.edits) {
      const edit: Edit = { axis: item.axis, at: item.at, count: item.count };
      expect(adjustForEdit(item.input, edit, "Sheet1", true), item.input).toBe(
        item.out,
      );
    }
  });

  it("formats numbers", () => {
    for (const [value, text] of cases.numbers) {
      expect(formatNumber(value)).toBe(text);
    }
  });
});

describe("references", () => {
  it("leaves other tabs' references alone on an edit", () => {
    const edit: Edit = { axis: "row", at: 0, count: 1 };
    expect(adjustForEdit("=A1+Data!A1", edit, "Data", false)).toBe(
      "=A1+Data!A2",
    );
  });

  it("renames a tab in formulas", () => {
    expect(renameTabRefs("=Data!A1+data!B2+A1", "Data", "Costs 2027")).toBe(
      "='Costs 2027'!A1+'Costs 2027'!B2+A1",
    );
  });

  it("keeps a long chain of formulas without a stack overflow", () => {
    const cells: Record<string, string> = { A1: "1" };
    for (let row = 2; row <= 5000; row++) cells[`A${row}`] = `=A${row - 1}+1`;
    const evaluator = createEvaluator(bookOf({ Sheet1: cells }));
    const values = evaluator.tabValues(0);
    expect(values.get(cellKey(4999, 0))).toBe(5000);
  });
});
