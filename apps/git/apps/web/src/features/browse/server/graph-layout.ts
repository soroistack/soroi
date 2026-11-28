import type { Commit } from "~/features/browse/browse";
import type { GraphLine, GraphRow } from "~/features/browse/graph";

// Caps the graph width. Lanes past the cap share the last column.
export const MAX_LANES = 12;

interface Lane {
  sha: string;
  color: number;
  hidden?: boolean;
}

const emptyLane = (): Lane => ({ sha: "", color: 0 });

function clampRow(r: GraphRow) {
  const c = (x: number) => Math.min(x, MAX_LANES - 1);
  r.col = c(r.col);
  for (const l of r.lines) {
    l.x1 = c(l.x1);
    l.x2 = c(l.x2);
  }
}

// Gives each commit a column and the lines to draw in its row. Commits must come children first.
// Each lane holds the sha it expects next. A commit takes the leftmost lane that expects it, and other
// lanes that expect it join it. The first parent continues in that lane. Other parents use a lane that
// already expects them, or a free lane. Reserve keeps lane 0 for that sha, so the default branch stays left.
export function layout(commits: Commit[], reserve: string): GraphRow[] {
  const lanes: Lane[] = [];
  let color = 0;
  const newColor = () => color++;
  if (reserve) lanes.push({ sha: reserve, color: newColor(), hidden: true });
  const lane = (i: number) => lanes[i] ?? emptyLane();
  const free = (skip: number) => {
    const i = lanes.findIndex((l, j) => l.sha === "" && j !== skip);
    if (i >= 0) return i;
    lanes.push(emptyLane());
    return lanes.length - 1;
  };
  const rows: GraphRow[] = [];
  for (const c of commits) {
    const lines: GraphLine[] = [];
    let col = -1;
    lanes.forEach((l, i) => {
      if (l.sha !== c.sha) return;
      if (col < 0) col = i;
      if (!l.hidden)
        lines.push({ x1: i, y1: 0, x2: col, y2: 1, color: l.color });
    });
    if (col < 0) {
      col = free(-1);
      lanes[col] = { sha: c.sha, color: newColor() };
    }
    const rowColor = lane(col).color;
    lanes.forEach((l, i) => {
      if (l.sha !== "" && l.sha !== c.sha && !l.hidden)
        lines.push({ x1: i, y1: 0, x2: i, y2: 2, color: l.color });
      if (l.sha === c.sha && i !== col) lanes[i] = emptyLane();
    });
    const [first, ...others] = c.parents;
    if (first === undefined) lanes[col] = emptyLane();
    else {
      lanes[col] = { sha: first, color: rowColor };
      lines.push({ x1: col, y1: 1, x2: col, y2: 2, color: rowColor });
    }
    for (const p of others) {
      let target = lanes.findIndex((l) => l.sha === p && !l.hidden);
      if (target < 0) {
        target = free(col);
        lanes[target] = { sha: p, color: newColor() };
      }
      lines.push({
        x1: col,
        y1: 1,
        x2: target,
        y2: 2,
        color: lane(target).color,
      });
    }
    while (lanes.length > 0 && lanes[lanes.length - 1]?.sha === "") lanes.pop();
    const row: GraphRow = { ...c, col, color: rowColor, lines };
    clampRow(row);
    rows.push(row);
  }
  return rows;
}
