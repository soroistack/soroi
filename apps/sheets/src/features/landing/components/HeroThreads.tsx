import type { HeroLayout } from "~/features/landing/hero-script";
import { HEAD_H, HEAD_W, ROW_H } from "~/features/grid/geometry";
import { COSTS } from "~/features/landing/demo-budget";
import { STOVE } from "~/features/landing/hero-script";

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
  const { total, budget } = layout;
  const edge = (col: number) => HEAD_W + edges[col]!;
  const middle = (row: number) => HEAD_H + (row + 0.5) * ROW_H;
  const beside = total.col > 1;
  const x = edge(2);
  const out = x + 24;
  const y = middle(total.row) - (beside ? 0 : 4);
  const joinEnd = beside
    ? `V${y + 6}Q${out} ${y} ${out + 6} ${y}H${edge(total.col - 1)}`
    : `V${y - 6}Q${out} ${y} ${out - 6} ${y}H${x}`;
  const start = beside ? COSTS.length : 1;
  const turn = beside ? -6 : 6;
  const right = edge(total.col + 1);
  const from = middle(total.row) + (beside ? 0 : 5);
  const end = middle(layout.left.row);
  const threads = [
    `M${x} ${middle(start)}H${out - 6}Q${out} ${middle(start)} ${out} ${middle(start) + turn}${joinEnd}`,
    `M${right} ${from}H${right + 8}Q${right + 14} ${from} ${right + 14} ${from + 6}V${end - 6}Q${right + 14} ${end} ${right + 8} ${end}H${right}`,
  ];
  const pulses = [`M${x} ${middle(STOVE.row)}H${out}${joinEnd}`, threads[1]!];
  const joining = [
    COSTS.map((_, i) => i + 1)
      .filter((row) => row !== start)
      .map((row) => `M${x} ${middle(row)}H${out}`),
    [`M${right} ${middle(budget.row)}H${right + 14}`],
  ];
  const ends = [
    [beside ? edge(total.col - 1) : x, y],
    [right, end],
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
          {joining[i]!.map((join) => (
            <path key={join} d={join} pathLength={1} />
          ))}
          <circle cx={ends[i]![0]} cy={ends[i]![1]} r="4" />
          <path d={pulses[i]} pathLength={1} className="sheets-pulse" />
        </g>
      ))}
    </svg>
  );
}
