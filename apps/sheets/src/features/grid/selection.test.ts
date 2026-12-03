import { describe, expect, it } from "vitest";
import { fill, jump, pasteChanges, pickAt } from "~/features/grid/selection";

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
      row === 0 ? { input: "=A1*2", bold: true } : undefined;
    expect(fill({ top: 0, bottom: 2, left: 1, right: 1 }, "down", get)).toEqual(
      [
        { row: 1, col: 1, input: "=A2*2", bold: true },
        { row: 2, col: 1, input: "=A3*2", bold: true },
      ],
    );
  });

  it("pastes copied formulas moved by the distance, and fills an area with one cell", () => {
    const copied = [[{ input: "=A1", bold: false }]];
    expect(
      pasteChanges({ top: 4, bottom: 5, left: 2, right: 2 }, copied, {
        row: 0,
        col: 1,
      }),
    ).toEqual([
      { row: 4, col: 2, input: "=B5", bold: false },
      { row: 5, col: 2, input: "=B6", bold: false },
    ]);
    const text = [
      [
        { input: "=A1", bold: false },
        { input: "x", bold: false },
      ],
    ];
    expect(
      pasteChanges({ top: 1, bottom: 1, left: 0, right: 0 }, text, null),
    ).toEqual([
      { row: 1, col: 0, input: "=A1", bold: false },
      { row: 1, col: 1, input: "x", bold: false },
    ]);
  });
});

describe("picking references with clicks", () => {
  it("picks after operators and replaces a just-picked reference", () => {
    expect(pickAt("=", null)).toBe(1);
    expect(pickAt("=SUM(", null)).toBe(5);
    expect(pickAt("=A1+ ", null)).toBe(5);
    expect(pickAt("=B2", 1)).toBe(1);
    expect(pickAt("=B2", null)).toBeNull();
    expect(pickAt("=B2*2", 1)).toBeNull();
    expect(pickAt("12+", null)).toBeNull();
  });
});
