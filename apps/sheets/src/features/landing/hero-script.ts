import type { Picked, Pos } from "~/features/grid/selection";
import type { DemoCell } from "~/features/landing/demo-trip";
import { cellKey, cellName } from "~/features/formulas/address";
import { pickCell } from "~/features/grid/selection";
import {
  COSTS,
  costCells,
  headCells,
  NEW_CABIN_PRICE,
} from "~/features/landing/demo-trip";
import { PLAIN } from "~/features/workbooks/format";

const LAST_COST = COSTS.length;
export const CABIN: Pos = { row: 2, col: 2 };

// Wide screens have the total beside the costs, narrow ones below them.
export type HeroLayout = {
  widths: Record<string, number>;
  cols: number;
  rows: number;
  total: Pos;
  each: Pos;
  labels: { total: Pos; each: Pos };
};

export const wideLayout: HeroLayout = {
  widths: { "0": 200, "1": 96, "2": 104, "3": 76, "4": 160, "5": 76, "6": 160 },
  cols: 13,
  rows: 9,
  total: { row: 1, col: 4 },
  each: { row: 1, col: 6 },
  labels: { total: { row: 0, col: 4 }, each: { row: 0, col: 6 } },
};

export const tallLayout: HeroLayout = {
  widths: { "0": 132, "1": 68, "2": 80, "3": 44 },
  cols: 9,
  rows: 10,
  total: { row: 7, col: 2 },
  each: { row: 8, col: 2 },
  labels: { total: { row: 7, col: 0 }, each: { row: 8, col: 0 } },
};

export type HeroScene = {
  cells: DemoCell[];
  active: Pos;
  edit: { text: string; picked?: Picked } | null;
  // How many of the threads are drawn: costs to total, total to each family.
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
  let scene: HeroScene = {
    cells: [
      ...headCells,
      ...COSTS.slice(0, -1).flatMap((cost, i) => costCells(cost, i + 2)),
      { ...layout.labels.total, input: "Total", ...PLAIN, bold: true },
      { ...layout.labels.each, input: "Each family", ...PLAIN, bold: true },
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

  show({}, 900);
  typed.forEach((cell, i) => {
    type(cell.input, 60);
    show({}, 160);
    enter(
      cell,
      {
        active:
          i < 2
            ? { row: cell.row, col: i + 1 }
            : { row: LAST_COST + 1, col: 2 },
      },
      180,
    );
  });

  show({ pointer: { row: LAST_COST + 1, col: 3 } }, 300);
  show({ pointer: layout.total }, 550);
  show({ active: layout.total }, 350);
  type("=SUM(", 110);
  show({ pointer: { row: 1, col: 2 } }, 550);
  for (let row = 1; row <= LAST_COST; row++)
    pick({ row, col: 2 }, row > 1, row === LAST_COST ? 450 : 110);
  type(")", 350);
  enter(
    { ...layout.total, input: scene.edit!.text, ...PLAIN, ...euro },
    { threads: 1 },
    1300,
  );

  show({ pointer: layout.each }, 500);
  show({ active: layout.each }, 300);
  type("=", 200);
  show({ pointer: layout.total }, 500);
  pick(layout.total, false, 450);
  type("/2", 180);
  show({}, 200);
  enter(
    { ...layout.each, input: scene.edit!.text, ...PLAIN, ...euro },
    { threads: 2 },
    1500,
  );

  show({ pointer: CABIN }, 650);
  show({ active: CABIN }, 450);
  show({ pointer: null }, 100);
  type(NEW_CABIN_PRICE, 220);
  show({}, 350);
  enter(
    { ...CABIN, input: NEW_CABIN_PRICE, ...PLAIN, ...euro },
    { pulse: true },
    1800,
  );
  show({}, 0);
  return frames;
}

export const heroFrames = {
  wide: buildFrames(wideLayout),
  tall: buildFrames(tallLayout),
};

/** What the film does, for people who do not see it. */
export const heroLabel = `A sheet with the costs of a trip. SUM adds up ${cellName(1, 2)} to ${cellName(LAST_COST, 2)}, half of it is the share of each family, and both change when the price of the cabin does`;
