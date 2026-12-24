import type { HeroLayout } from "~/features/landing/hero-script";
import { HEAD_H, HEAD_W, ROW_H } from "~/features/grid/geometry";
import { COSTS } from "~/features/landing/demo-trip";
import { CABIN } from "~/features/landing/hero-script";

// The way of the numbers: from the costs to the total, and from the total to each family.
export function HeroThreads({
  layout,
  edges,
  drawn,
  pulse,
}: {
  layout: HeroLayout;
  edges: number[];
  drawn: number;
  pulse: boolean;
}) {
  const { total, each } = layout;
  const left = (col: number) => HEAD_W + edges[col]!;
  const middle = (row: number) => HEAD_H + (row + 0.5) * ROW_H;
  const x = left(3);
  const top = middle(1);
  const bottom = middle(COSTS.length);
  const beside = total.col > 2;
  const out = x + 24;
  const y = middle(total.row);
  const threads = beside
    ? [
        `M${x} ${bottom}H${out - 6}Q${out} ${bottom} ${out} ${bottom - 6}V${y + 6}Q${out} ${y} ${out + 6} ${y}H${left(total.col)}`,
        `M${left(total.col + 1)} ${y}H${left(each.col)}`,
      ]
    : [
        `M${x} ${top}H${out - 6}Q${out} ${top} ${out} ${top + 6}V${y - 10}Q${out} ${y - 4} ${out - 6} ${y - 4}H${x}`,
        `M${x} ${y + 5}H${x + 8}Q${x + 14} ${y + 5} ${x + 14} ${y + 11}V${middle(each.row) - 6}Q${x + 14} ${middle(each.row)} ${x + 8} ${middle(each.row)}H${x}`,
      ];
  const from = middle(CABIN.row);
  const pulses = beside
    ? [
        `M${x} ${from}H${out}V${y + 6}Q${out} ${y} ${out + 6} ${y}H${left(total.col)}`,
        threads[1]!,
      ]
    : [
        `M${x} ${from}H${out}V${y - 10}Q${out} ${y - 4} ${out - 6} ${y - 4}H${x}`,
        threads[1]!,
      ];
  // The costs that join the first thread. The one where it starts is already on it.
  const joining = COSTS.map((_, i) => i + 1).filter(
    (row) => row !== (beside ? COSTS.length : 1),
  );
  const ends = beside
    ? [
        [left(total.col), y],
        [left(each.col), y],
      ]
    : [
        [x, y - 4],
        [x, middle(each.row)],
      ];
  return (
    <svg className="sheets-threads">
      {threads.map((d, i) => (
        <g
          key={d}
          data-drawn={drawn > i || undefined}
          data-pulse={pulse || undefined}
        >
          <path d={d} pathLength={1} />
          {i === 0
            ? joining.map((row) => (
                <path
                  key={row}
                  d={`M${x} ${middle(row)}H${out}`}
                  pathLength={1}
                />
              ))
            : null}
          <circle cx={ends[i]![0]} cy={ends[i]![1]} r="4" />
          <path d={pulses[i]} pathLength={1} className="sheets-pulse" />
        </g>
      ))}
    </svg>
  );
}
