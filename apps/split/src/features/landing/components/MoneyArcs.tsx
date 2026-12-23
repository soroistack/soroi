import type { Transfer } from "~/features/money/settle";

// The rows of the people are 56 high with a gap of 12, so the arcs need no measuring.
const ROW = 68;
const middle = (index: number) => 28 + index * ROW;

function arc(from: number, to: number) {
  const reach = 14 + Math.abs(from - to) * 38;
  return `M0 ${middle(from)}C${reach} ${middle(from)} ${reach} ${middle(to)} 0 ${middle(to)}`;
}

// The money between people: a dashed arc is still owed, a full one is paid. The dot is on the receiver.
export function MoneyArcs({
  order,
  plan,
  made,
}: {
  order: string[];
  plan: Transfer[];
  made: Transfer[];
}) {
  const height = order.length * ROW - 12;
  const arcs = [
    ...made.map((move) => ({ ...move, paid: true })),
    ...plan.map((move) => ({ ...move, paid: false })),
  ];
  return (
    <svg
      aria-hidden
      viewBox={`0 0 100 ${height}`}
      preserveAspectRatio="none"
      className="split-arcs"
    >
      {arcs.map((move) => {
        const to = order.indexOf(move.to);
        return (
          <g
            key={`${move.from}-${move.to}-${move.paid}-${move.amount}`}
            data-paid={move.paid || undefined}
          >
            <path
              d={arc(order.indexOf(move.from), to)}
              pathLength={move.paid ? 1 : undefined}
              vectorEffect="non-scaling-stroke"
            />
            <path
              d={`M0 ${middle(to)}h0.01`}
              vectorEffect="non-scaling-stroke"
              className="split-dot"
            />
          </g>
        );
      })}
    </svg>
  );
}
