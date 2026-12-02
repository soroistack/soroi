import type {
  BranchSummary,
  ChangeSummary,
} from "~/features/translations/translation-types";
import { laneColor, layoutTree } from "~/features/branches/branch-tree";
import { ChangeTreeRow } from "~/features/branches/components/ChangeTreeRow";

// One row is h-14. The graph and the rows must use the same height.
const ROW = 56;
const LANE = 18;
const PAD = 14;
// A curve from a lane below the row into a node on another lane, like a fork or merge line in git.
function link(fromX: number, toX: number, y: number) {
  const below = y + ROW / 2;
  return `M ${fromX} ${below} C ${fromX} ${y + ROW / 6}, ${toX} ${below - ROW / 6}, ${toX} ${y}`;
}

export function ChangeTree({
  slug,
  changes,
  branches,
}: {
  slug: string;
  changes: ChangeSummary[];
  branches: BranchSummary[];
}) {
  const layout = layoutTree(changes, branches);
  const width = PAD * 2 + (layout.lanes - 1) * LANE;
  const height = layout.rows.length * ROW;
  const x = (lane: number) => PAD + lane * LANE;
  const y = (row: number) => row * ROW + ROW / 2;

  return (
    <div className="rounded-panel border-line bg-surface relative overflow-hidden border">
      <svg
        aria-hidden
        width={width}
        height={height}
        className="pointer-events-none absolute top-0 left-0"
      >
        {layout.rails.map((rail) => (
          <line
            key={rail.ref}
            x1={x(rail.lane)}
            x2={x(rail.lane)}
            y1={rail.endsBelowTop ? y(rail.top) + ROW / 2 : y(rail.top)}
            y2={rail.openBottom ? height : y(rail.bottom)}
            stroke={laneColor(rail.lane)}
            strokeWidth={2}
          />
        ))}
        {layout.rows.map((row, index) =>
          row.kind === "fork" ? (
            <path
              key={`fork-${row.ref}`}
              d={link(x(row.parentLane), x(row.lane), y(index))}
              fill="none"
              stroke={laneColor(row.lane)}
              strokeWidth={2}
            />
          ) : null,
        )}
        {layout.merges.map((merge) => (
          <path
            key={`merge-${merge.row}`}
            d={link(x(merge.fromLane), x(merge.toLane), y(merge.row))}
            fill="none"
            stroke={laneColor(merge.fromLane)}
            strokeWidth={2}
          />
        ))}
        {layout.rows.map((row, index) => {
          const merge = row.kind === "change" && row.change.mergedBranch;
          return (
            <circle
              key={row.kind === "fork" ? `node-${row.ref}` : row.change.id}
              cx={x(row.lane)}
              cy={y(index)}
              r={row.kind === "fork" ? 4 : merge ? 6 : 5}
              fill={
                row.kind === "fork"
                  ? "var(--color-surface)"
                  : laneColor(row.lane)
              }
              stroke={
                row.kind === "fork"
                  ? laneColor(row.lane)
                  : "var(--color-surface)"
              }
              strokeWidth={2}
            />
          );
        })}
      </svg>
      <ol className="divide-line flex flex-col divide-y">
        {layout.rows.map((row, index) => (
          <ChangeTreeRow
            key={row.kind === "fork" ? `fork-${row.ref}` : row.change.id}
            slug={slug}
            row={row}
            indent={width}
            mergedLane={
              layout.merges.find((merge) => merge.row === index)?.fromLane
            }
          />
        ))}
      </ol>
    </div>
  );
}
