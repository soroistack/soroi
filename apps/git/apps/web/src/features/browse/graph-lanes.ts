import type { GraphLine } from "~/features/browse/graph";

// ROW matches the h-9 class of a graph row, so the SVG rows line up with the list.
export const ROW = 36;
const LANE = 16;
const PAD = 8;

const colors = [
  "--accent",
  "--ion",
  "--plasma",
  "--avatar-4",
  "--avatar-5",
  "--avatar-6",
  "--avatar-7",
  "--avatar-8",
];

export const laneColor = (i: number) =>
  `var(${colors[i % colors.length] ?? "--accent"})`;
export const laneX = (col: number) => PAD + col * LANE + LANE / 2;
export const graphWidth = (lanes: number) =>
  PAD * 2 + Math.max(lanes, 1) * LANE;

export function linePath(l: GraphLine, row: number) {
  const y1 = row * ROW + (l.y1 * ROW) / 2;
  const y2 = row * ROW + (l.y2 * ROW) / 2;
  const x1 = laneX(l.x1);
  const x2 = laneX(l.x2);
  if (x1 === x2) return `M${x1} ${y1}V${y2}`;
  // Lines meet a dot sideways and leave it sideways, so a merge reads as a turn into or out of that commit.
  return l.y2 === 1
    ? `M${x1} ${y1}Q${x1} ${y2} ${x2} ${y2}`
    : `M${x1} ${y1}Q${x2} ${y1} ${x2} ${y2}`;
}
