import type { GraphRow } from "~/features/browse/graph";
import {
  graphWidth,
  laneColor,
  laneX,
  linePath,
  ROW,
} from "~/features/browse/graph-lanes";

export function CommitGraph({
  rows,
  lanes,
}: {
  rows: GraphRow[];
  lanes: number;
}) {
  return (
    <svg
      aria-hidden
      width={graphWidth(lanes)}
      height={rows.length * ROW}
      className="pointer-events-none absolute top-0 left-0"
      fill="none"
      strokeWidth={2}
      strokeLinecap="round"
    >
      {rows.map((r, i) =>
        r.lines.map((l, j) => (
          <path
            key={`${r.sha}-${j}`}
            d={linePath(l, i)}
            stroke={laneColor(l.color)}
          />
        )),
      )}
      {rows.map((r, i) =>
        r.parents.length > 1 ? (
          <circle
            key={r.sha}
            cx={laneX(r.col)}
            cy={i * ROW + ROW / 2}
            r={4}
            fill="var(--surface)"
            stroke={laneColor(r.color)}
          />
        ) : (
          <circle
            key={r.sha}
            cx={laneX(r.col)}
            cy={i * ROW + ROW / 2}
            r={4.5}
            fill={laneColor(r.color)}
            stroke="var(--surface)"
            strokeWidth={1.5}
          />
        ),
      )}
    </svg>
  );
}
