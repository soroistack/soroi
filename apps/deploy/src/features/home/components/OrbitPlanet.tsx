import type { Planet } from "~/features/home/components/orbit-map-layout";
import { selectOnKey } from "~/features/home/components/orbit-keys";

const TONE_COLORS = {
  ion: "var(--color-ion)",
  flare: "var(--color-flare)",
  danger: "var(--color-danger)",
  off: "var(--color-fg-subtle)",
} as const;

interface OrbitPlanetProps {
  planet: Planet;
  sublabel: string;
  label: string;
  selected: boolean;
  gradientPrefix: string;
  onSelect: () => void;
}

// A server: its glow follows live CPU, its rings carry the apps. The whole system is the target.
export function OrbitPlanet({
  planet,
  sublabel,
  label,
  selected,
  gradientPrefix,
  onSelect,
}: OrbitPlanetProps) {
  const color = TONE_COLORS[planet.tone];
  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-expanded={selected}
      aria-controls="orbit-focus-card"
      data-orbit-target={planet.id}
      className="group/planet cursor-pointer outline-none"
      onClick={onSelect}
      onKeyDown={selectOnKey(onSelect)}
    >
      <circle cx={planet.x} cy={planet.y} r={planet.hitR} fill="transparent" />
      {planet.rings.map((ring, index) => (
        <circle
          key={ring}
          cx={planet.x}
          cy={planet.y}
          r={ring}
          fill="none"
          stroke="var(--color-line-strong)"
          strokeDasharray={index === 0 ? undefined : "2 5"}
        />
      ))}
      <circle
        cx={planet.x}
        cy={planet.y}
        r={planet.r * 2.6}
        fill={`url(#${gradientPrefix}-glow-${planet.tone})`}
        opacity={planet.tone === "off" ? 0 : planet.glow}
      />
      <circle
        cx={planet.x}
        cy={planet.y}
        r={planet.r + 6}
        fill="none"
        stroke="var(--color-ion)"
        strokeWidth={1.5}
        className={
          selected
            ? "opacity-100"
            : "opacity-0 transition-opacity duration-150 group-hover/planet:opacity-50 group-focus-visible/planet:opacity-100"
        }
      />
      <circle
        cx={planet.x}
        cy={planet.y}
        r={planet.r}
        fill={`url(#${gradientPrefix}-planet-body)`}
        stroke={color}
        strokeOpacity={selected ? 1 : 0.6}
        strokeWidth={selected ? 1.5 : 1}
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
        y={planet.labelY + 13}
        textAnchor="middle"
        className="fill-fg-subtle font-mono text-[10px] tabular-nums"
      >
        {sublabel}
      </text>
    </g>
  );
}
