import type { DatabasePlanet } from "~/features/home/components/orbit-map-layout";
import { selectOnKey } from "~/features/home/components/orbit-keys";

const TONE_COLORS = {
  ion: "var(--color-ion)",
  flare: "var(--color-flare)",
  danger: "var(--color-danger)",
  off: "var(--color-fg-subtle)",
} as const;

interface OrbitDatabasePlanetProps {
  database: DatabasePlanet;
  sublabel: string;
  label: string;
  selected: boolean;
  gradientPrefix: string;
  onSelect: () => void;
}

// A managed database: a small planet with a disk stack on its face.
export function OrbitDatabasePlanet({
  database,
  sublabel,
  label,
  selected,
  gradientPrefix,
  onSelect,
}: OrbitDatabasePlanetProps) {
  const { x, y, r } = database;
  const color = TONE_COLORS[database.tone];
  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-expanded={selected}
      aria-controls="orbit-focus-card"
      data-orbit-target={database.id}
      className="group/db cursor-pointer outline-none"
      onClick={onSelect}
      onKeyDown={selectOnKey(onSelect)}
    >
      <circle cx={x} cy={y} r={database.hitR} fill="transparent" />
      <circle
        cx={x}
        cy={y}
        r={r * 2.2}
        fill={`url(#${gradientPrefix}-glow-${database.tone})`}
        opacity={database.tone === "off" ? 0 : 0.45}
      />
      <circle
        cx={x}
        cy={y}
        r={r + 5}
        fill="none"
        stroke="var(--color-ion)"
        strokeWidth={1.5}
        className={
          selected
            ? "opacity-100"
            : "opacity-0 transition-opacity duration-150 group-hover/db:opacity-50 group-focus-visible/db:opacity-100"
        }
      />
      <circle
        cx={x}
        cy={y}
        r={r}
        fill={`url(#${gradientPrefix}-planet-body)`}
        stroke={color}
        strokeOpacity={selected ? 1 : 0.7}
      />
      {[-3.5, 0, 3.5].map((dy) => (
        <ellipse
          key={dy}
          cx={x}
          cy={y + dy}
          rx={r * 0.48}
          ry={1.6}
          fill="none"
          stroke={color}
          strokeOpacity="0.7"
          strokeWidth={0.9}
        />
      ))}
      <text
        x={x}
        y={database.labelY}
        textAnchor="middle"
        className="fill-fg font-sans text-[12px] font-medium"
      >
        {database.name}
      </text>
      <text
        x={x}
        y={database.labelY + 13}
        textAnchor="middle"
        className="fill-fg-subtle font-mono text-[10px]"
      >
        {sublabel}
      </text>
    </g>
  );
}
