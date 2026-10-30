import type { CSSProperties } from "react";
import type { Moon } from "~/features/home/components/orbit-map-layout";
import { selectOnKey } from "~/features/home/components/orbit-keys";
import { orbitPosition } from "~/features/home/components/orbit-map-layout";

const MOON_COLORS = {
  live: "var(--color-ion)",
  deploying: "var(--color-flare)",
  failed: "var(--color-danger)",
  idle: "var(--color-fg-subtle)",
} as const;

// Mono digits are 0.6em wide, so the name's pill fits without measuring.
const CHAR_WIDTH = 6;

interface OrbitMoonProps {
  moon: Moon;
  label: string;
  selected: boolean;
  onSelect: () => void;
}

// An app on its ring. The ring group turns it; its name pill turns back to stay upright.
export function OrbitMoon({ moon, label, selected, onSelect }: OrbitMoonProps) {
  const at = orbitPosition(moon);
  const pillWidth = moon.name.length * CHAR_WIDTH + 12;
  return (
    <g transform={`translate(${at.x} ${at.y})`}>
      <g
        role="button"
        tabIndex={0}
        aria-label={label}
        aria-controls="orbit-focus-card"
        data-orbit-target={moon.id}
        className="group/moon cursor-pointer outline-none"
        onClick={onSelect}
        onKeyDown={selectOnKey(onSelect)}
      >
        <circle r={moon.hitR} fill="transparent" />
        {moon.online ? (
          <circle
            r={moon.r + 3}
            fill="none"
            stroke="var(--color-ion)"
            strokeOpacity="0.35"
          />
        ) : null}
        {moon.state === "failed" ? (
          <circle
            r={moon.r + 3}
            fill="none"
            stroke="var(--color-danger)"
            className="status-ping [transform-origin:center] [transform-box:fill-box]"
          />
        ) : null}
        <circle
          r={moon.r + 5}
          fill="none"
          stroke="var(--color-fg)"
          strokeWidth={1.25}
          className={
            selected
              ? "opacity-100"
              : "opacity-0 transition-opacity duration-150 group-hover/moon:opacity-60 group-focus-visible/moon:opacity-100"
          }
        />
        <circle
          r={moon.r}
          fill={MOON_COLORS[moon.state]}
          fillOpacity={moon.state === "live" ? moon.brightness : 0.9}
          className={
            moon.state === "live"
              ? "drop-shadow-[0_0_3px_var(--color-ion)]"
              : undefined
          }
        />
        <g
          aria-hidden
          className="orbit-upright pointer-events-none opacity-0 transition-opacity duration-150 group-hover/moon:opacity-100 group-focus-visible/moon:opacity-100"
          style={{ "--spin": `${moon.period}s` } as CSSProperties}
        >
          <rect
            x={-pillWidth / 2}
            y={-moon.r - 22}
            width={pillWidth}
            height={16}
            rx={8}
            fill="var(--color-surface-solid)"
            stroke="var(--color-line-strong)"
          />
          <text
            y={-moon.r - 11}
            textAnchor="middle"
            className="fill-fg font-mono text-[10px]"
          >
            {moon.name}
          </text>
        </g>
      </g>
    </g>
  );
}
