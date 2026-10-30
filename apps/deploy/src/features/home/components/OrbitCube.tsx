// A small isometric cube: the shared Postgres on its orbit.
export function OrbitCube({
  x,
  y,
  size,
}: {
  x: number;
  y: number;
  size: number;
}) {
  const h = size * 0.5;
  return (
    <g>
      <path
        d={`M${x} ${y - size} L${x + size} ${y - h} L${x} ${y} L${x - size} ${y - h} Z`}
        fill="var(--color-flare)"
        fillOpacity="0.55"
      />
      <path
        d={`M${x - size} ${y - h} L${x} ${y} L${x} ${y + size} L${x - size} ${y + h} Z`}
        fill="var(--color-flare)"
        fillOpacity="0.3"
      />
      <path
        d={`M${x + size} ${y - h} L${x} ${y} L${x} ${y + size} L${x + size} ${y + h} Z`}
        fill="var(--color-flare)"
        fillOpacity="0.16"
      />
      <path
        d={`M${x} ${y - size} L${x + size} ${y - h} L${x + size} ${y + h} L${x} ${y + size} L${x - size} ${y + h} L${x - size} ${y - h} Z`}
        fill="none"
        stroke="var(--color-flare)"
        strokeWidth={0.8}
        strokeLinejoin="round"
      />
    </g>
  );
}
