import { describe, expect, it } from "vitest";
import {
  fill,
  jump,
  pasteChanges,
  pickAt,
  pickCell,
} from "~/features/grid/selection";
import { PLAIN } from "~/features/workbooks/format";

const filled = new Set(["0:0", "1:0", "2:0", "6:0"]);
const has = (row: number, col: number) => filled.has(`${row}:${col}`);
const last = { row: 99, col: 25 };

describe("grid moves", () => {
  it("jumps to the end of a block, then to the next block, then to the edge", () => {
    expect(jump({ row: 0, col: 0 }, 1, 0, has, last)).toEqual({
      row: 2,
      col: 0,
    });
    expect(jump({ row: 2, col: 0 }, 1, 0, has, last)).toEqual({
      row: 6,
      col: 0,
    });
    expect(jump({ row: 6, col: 0 }, 1, 0, has, last)).toEqual({
      row: 99,
      col: 0,
    });
    expect(jump({ row: 6, col: 0 }, -1, 0, has, last)).toEqual({
      row: 2,
      col: 0,
    });
  });

  it("fills down with references moved", () => {
    const get = (row: number) =>
      row === 0 ? { input: "=A1*2", ...PLAIN, bold: true } : undefined;
    expect(fill({ top: 0, bottom: 2, left: 1, right: 1 }, "down", get)).toEqual(
      [
        { row: 1, col: 1, input: "=A2*2", ...PLAIN, bold: true },
        { row: 2, col: 1, input: "=A3*2", ...PLAIN, bold: true },
      ],
    );
  });

  it("pastes copied formulas moved by the distance, and fills an area with one cell", () => {
    const copied = [[{ input: "=A1", ...PLAIN }]];
    expect(
      pasteChanges({ top: 4, bottom: 5, left: 2, right: 2 }, copied, {
        row: 0,
        col: 1,
      }),
    ).toEqual([
      { row: 4, col: 2, input: "=B5", ...PLAIN },
      { row: 5, col: 2, input: "=B6", ...PLAIN },
    ]);
    const text = [
      [
        { input: "=A1", ...PLAIN },
        { input: "x", ...PLAIN },
      ],
    ];
    expect(
      pasteChanges({ top: 1, bottom: 1, left: 0, right: 0 }, text, null),
    ).toEqual([
      { row: 1, col: 0, input: "=A1", ...PLAIN },
      { row: 1, col: 1, input: "x", ...PLAIN },
    ]);
  });
});

describe("picking references with clicks", () => {
  it("picks after operators and replaces a just-picked reference", () => {
    expect(pickAt("=", null)).toBe(1);
    expect(pickAt("=SUM(", null)).toBe(5);
    expect(pickAt("=A1+ ", null)).toBe(5);
    const b2 = { at: 1, anchor: { row: 1, col: 1 }, focus: { row: 1, col: 1 } };
    expect(pickAt("=B2", b2)).toBe(1);
    expect(pickAt("=B2", null)).toBeNull();
    expect(pickAt("=B2*2", b2)).toBeNull();
    expect(pickAt("12+", null)).toBeNull();
  });

  it("grows a picked cell into a range, top left first", () => {
    const first = pickCell("=SUM(", null, { row: 7, col: 3 }, false)!;
    expect(first.text).toBe("=SUM(D8");
    const range = pickCell(first.text, first.picked, { row: 1, col: 1 }, true)!;
    expect(range.text).toBe("=SUM(B2:D8");
    const moved = pickCell(
      range.text,
      range.picked,
      { row: 0, col: 0 },
      false,
    )!;
    expect(moved.text).toBe("=SUM(A1");
    expect(pickCell("=A1", null, { row: 0, col: 1 }, true)).toBeNull();
  });
});
