import type { Picked, Pos } from "~/features/grid/selection";
import type { DemoCell } from "~/features/landing/demo-budget";
import { cellKey, cellName } from "~/features/formulas/address";
import { pickCell } from "~/features/grid/selection";
import {
  BUDGET,
  COSTS,
  costCells,
  headCells,
  NEW_STOVE_PRICE,
} from "~/features/landing/demo-budget";
import { PLAIN } from "~/features/workbooks/format";

const LAST_COST = COSTS.length;
export const STOVE: Pos = { row: 2, col: 1 };

export type HeroLayout = {
  widths: Record<string, number>;
  cols: number;
  rows: number;
  total: Pos;
  budget: Pos;
  left: Pos;
};

export const wideLayout: HeroLayout = {
  widths: { "0": 230, "1": 130, "2": 110, "3": 130, "4": 140 },
  cols: 13,
  rows: 8,
  total: { row: 1, col: 4 },
  budget: { row: 2, col: 4 },
  left: { row: 3, col: 4 },
};

export const tallLayout: HeroLayout = {
  widths: { "0": 150, "1": 116, "2": 44 },
  cols: 9,
  rows: 10,
  total: { row: 7, col: 1 },
  budget: { row: 8, col: 1 },
  left: { row: 9, col: 1 },
};

export type HeroScene = {
  cells: DemoCell[];
  active: Pos;
  edit: { text: string; picked?: Picked } | null;
  threads: number;
  // The new price runs along the threads.
  pulse: boolean;
  pointer: Pos | null;
};

function put(cells: DemoCell[], cell: DemoCell) {
  const key = cellKey(cell.row, cell.col);
  return [...cells.filter((c) => cellKey(c.row, c.col) !== key), cell];
}

// Every layout gives the same number of frames with the same times.
function buildFrames(layout: HeroLayout) {
  const typed = costCells(COSTS[LAST_COST - 1]!, LAST_COST + 1);
  const euro = { numberFormat: "euro" } as const;
  const leftFormat = { ...PLAIN, bold: true, fill: "green" } as const;
  function label(pos: Pos) {
    return { row: pos.row, col: pos.col - 1 };
  }
  let scene: HeroScene = {
    cells: [
      ...headCells,
      ...COSTS.slice(0, -1).flatMap((cost, i) => costCells(cost, i + 2)),
      { ...label(layout.total), input: "Total", ...PLAIN, bold: true },
      { ...label(layout.budget), input: "Budget", ...PLAIN },
      { ...layout.budget, input: BUDGET, ...PLAIN, ...euro },
      { ...label(layout.left), input: "Left", ...leftFormat },
      { ...layout.left, input: "", ...leftFormat },
    ],
    active: { row: LAST_COST, col: 0 },
    edit: null,
    threads: 0,
    pulse: false,
    pointer: null,
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }
  function type(text: string, ms: number) {
    const before = scene.edit?.text ?? "";
    for (let end = 1; end <= text.length; end++)
      show({ edit: { text: before + text.slice(0, end) } }, ms);
  }
  function pick(pos: Pos, extend: boolean, ms: number) {
    const edit = scene.edit!;
    show(
      { edit: pickCell(edit.text, edit.picked, pos, extend), pointer: pos },
      ms,
    );
  }
  function enter(cell: DemoCell, next: Partial<HeroScene>, ms: number) {
    show({ cells: put(scene.cells, cell), edit: null, ...next }, ms);
  }

  show({}, 800);
  typed.forEach((cell, i) => {
    type(cell.input, 60);
    show({}, 160);
    enter(
      cell,
      {
        active:
          i === 0 ? { row: LAST_COST, col: 1 } : { row: LAST_COST + 1, col: 1 },
      },
      180,
    );
  });

  show({ pointer: { row: LAST_COST + 1, col: 2 } }, 200);
  show({ pointer: layout.total }, 450);
  show({ active: layout.total }, 350);
  type("=SUM(", 110);
  show({ pointer: { row: 1, col: 1 } }, 550);
  for (let row = 1; row <= LAST_COST; row++)
    pick({ row, col: 1 }, row > 1, row === LAST_COST ? 450 : 110);
  type(")", 350);
  enter(
    { ...layout.total, input: scene.edit!.text, ...PLAIN, ...euro, bold: true },
    { threads: 1 },
    1200,
  );

  show({ pointer: layout.left }, 450);
  show({ active: layout.left }, 300);
  type("=", 200);
  show({ pointer: layout.budget }, 350);
  pick(layout.budget, false, 400);
  type("-", 200);
  show({ pointer: layout.total }, 350);
  pick(layout.total, false, 450);
  enter(
    { ...layout.left, input: scene.edit!.text, ...leftFormat, ...euro },
    { threads: 2 },
    1300,
  );

  show({ pointer: STOVE }, 650);
  show({ active: STOVE }, 450);
  show({ pointer: null }, 100);
  type(NEW_STOVE_PRICE, 220);
  show({}, 350);
  enter(
    { ...STOVE, input: NEW_STOVE_PRICE, ...PLAIN, ...euro },
    { pulse: true },
    1700,
  );
  show({ pointer: layout.total }, 450);
  show({ active: layout.total, pointer: null }, 0);
  return frames;
}

export const heroFrames = {
  wide: buildFrames(wideLayout),
  tall: buildFrames(tallLayout),
};

/** What the film does, for people who do not see it. */
export const heroLabel = `A sheet with the costs of a new sauna. SUM adds up ${cellName(1, 1)} to ${cellName(LAST_COST, 1)}, the budget minus the total is what is left, and both change when the stove costs more`;
