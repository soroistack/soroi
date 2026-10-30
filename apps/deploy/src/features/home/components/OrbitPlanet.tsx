import type { Planet } from "~/features/home/components/orbit-map-layout";

const TONE_COLORS = {
  ion: "var(--color-ion)",
  flare: "var(--color-flare)",
  danger: "var(--color-danger)",
  off: "var(--color-fg-subtle)",
} as const;

interface OrbitPlanetProps {
  planet: Planet;
  cpuLabel: string;
  highlighted: boolean;
}

// A server: its glow follows live CPU, its rings carry the apps.
export function OrbitPlanet({
  planet,
  cpuLabel,
  highlighted,
}: OrbitPlanetProps) {
  const color = TONE_COLORS[planet.tone];
  return (
    <g>
      {planet.rings.map((ring) => (
        <circle
          key={ring}
          cx={planet.x}
          cy={planet.y}
          r={ring}
          fill="none"
          stroke="var(--color-line-strong)"
          strokeDasharray={ring === planet.rings[0] ? undefined : "2 5"}
          vectorEffect="non-scaling-stroke"
        />
      ))}
      <circle
        cx={planet.x}
        cy={planet.y}
        r={planet.r * 2.6}
        fill={`url(#orbit-glow-${planet.tone})`}
        opacity={planet.tone === "off" ? 0 : planet.glow}
        className="transition-opacity duration-700"
      />
      <circle
        cx={planet.x}
        cy={planet.y}
        r={planet.r}
        fill="url(#orbit-planet-body)"
        stroke={color}
        strokeOpacity={highlighted ? 1 : 0.55}
        strokeWidth={highlighted ? 1.5 : 1}
        className="transition-[stroke-opacity] duration-150"
      />
      <circle
        cx={planet.x - planet.r * 0.32}
        cy={planet.y - planet.r * 0.36}
        r={planet.r * 0.38}
        fill={color}
        opacity={planet.tone === "off" ? 0.08 : 0.12 + planet.glow * 0.18}
      />
      <text
        x={planet.x}
        y={planet.labelY}
        textAnchor="middle"
        className="fill-fg font-sans text-[12px] font-medium"
      >
        {planet.name}
      </text>
      <text
        x={planet.x}
        y={planet.labelY + 14}
        textAnchor="middle"
        className="fill-fg-subtle font-mono text-[10.5px] tabular-nums"
      >
        {cpuLabel}
      </text>
    </g>
  );
}
