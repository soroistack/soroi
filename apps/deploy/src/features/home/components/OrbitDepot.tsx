import type { Depot } from "~/features/home/components/orbit-map-outposts";

const LABEL_CHARS = 14;

// File storage: a depot in the outer lane. The arc around it shows how full it is.
export function OrbitDepot({
  depot,
  highlighted,
}: {
  depot: Depot;
  highlighted: boolean;
}) {
  const { x, y, r } = depot;
  const side = r * 1.5;
  const full = depot.used >= 0.9;
  const label =
    depot.name.length > LABEL_CHARS
      ? `${depot.name.slice(0, LABEL_CHARS - 1)}…`
      : depot.name;
  return (
    <g>
      <circle cx={x} cy={y} r={depot.ringR + 6} fill="transparent" />
      <circle
        cx={x}
        cy={y}
        r={depot.ringR}
        fill="none"
        stroke="var(--color-line-strong)"
        strokeWidth={2}
      />
      {depot.usage ? (
        <path
          d={depot.usage}
          fill="none"
          stroke={full ? "var(--color-flare)" : "var(--color-ion)"}
          strokeWidth={2}
          strokeLinecap="round"
        />
      ) : null}
      <rect
        x={x - side / 2}
        y={y - side / 2}
        width={side}
        height={side}
        rx={2.5}
        fill="var(--color-surface-solid)"
        stroke={highlighted ? "var(--color-fg)" : "var(--color-fg-muted)"}
        strokeWidth={highlighted ? 1.4 : 1}
      />
      {[-0.18, 0.18].map((at) => (
        <line
          key={at}
          x1={x - side * 0.3}
          x2={x + side * 0.3}
          y1={y + side * at}
          y2={y + side * at}
          stroke="var(--color-fg-subtle)"
        />
      ))}
      <text
        x={x}
        y={depot.labelY}
        textAnchor="middle"
        className="fill-fg-muted font-sans text-[11px]"
      >
        {label}
      </text>
    </g>
  );
}
