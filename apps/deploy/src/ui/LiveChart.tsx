import type { ChartMarker } from "~/ui/chart-marker-layout";
import { useId } from "react";
import { motion } from "motion/react";
import { layoutChartMarkers } from "~/ui/chart-marker-layout";
import { cn } from "~/ui/class-names";
import { NumberTicker } from "~/ui/NumberTicker";
import { Skeleton } from "~/ui/Skeleton";
import { Tooltip } from "~/ui/Tooltip";

const TONE_COLORS = {
  ion: "var(--color-ion)",
  flare: "var(--color-flare)",
  plasma: "var(--color-plasma)",
} as const;

const HEIGHT = 100;
const GRID_LINES = [0.25, 0.5, 0.75];

interface LiveChartProps {
  // Oldest first. `t` is a timestamp in ms; a new `t` slides the chart one step.
  points: readonly { t: number; v: number }[];
  label: string;
  unit?: string;
  // Points visible at once.
  window?: number;
  min?: number;
  max?: number;
  tone?: keyof typeof TONE_COLORS;
  // Expected time between points. The slide lasts this long.
  intervalMs?: number;
  format?: (value: number) => string;
  // Moments marked with a thin line and a short label, e.g. deploys. `t` is in ms, as in points.
  // Close ones merge into one line with a count. Hover or focus lists them.
  markers?: readonly ChartMarker[];
  className?: string;
}

const MARKER_TONES = {
  neutral: { line: "bg-fg-subtle/60", label: "text-fg-muted" },
  danger: { line: "bg-danger/70", label: "text-danger" },
} as const;

export function LiveChart({
  points,
  label,
  unit,
  window = 30,
  min,
  max,
  tone = "ion",
  intervalMs = 1000,
  format = (value) => value.toFixed(1),
  markers = [],
  className,
}: LiveChartProps) {
  const gradientId = useId();
  const color = TONE_COLORS[tone];
  const visible = points.slice(-(window + 2));
  const latest = visible.at(-1);
  const values = visible.map((point) => point.v);
  const low = min ?? Math.min(...values);
  const high = max ?? Math.max(...values);
  const range = high - low || 1;
  const span = window + 1;

  const coords = visible.map((point, index) => ({
    x: span - (visible.length - 1 - index),
    y: HEIGHT - ((point.v - low) / range) * (HEIGHT - 8) - 4,
  }));
  const line = coords
    .map((c, index) => `${index === 0 ? "M" : "L"}${c.x} ${c.y.toFixed(2)}`)
    .join(" ");
  const first = coords[0];
  const last = coords.at(-1);
  const area =
    first && last ? `${line} L${last.x} ${HEIGHT} L${first.x} ${HEIGHT} Z` : "";
  const oldest = visible[0];
  const groups =
    first && last && oldest && latest
      ? layoutChartMarkers(markers, {
          x0: first.x,
          x1: last.x,
          t0: oldest.t,
          t1: latest.t,
        })
      : [];

  return (
    <figure className={cn("flex flex-col gap-3", className)}>
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="text-fg-muted text-sm">{label}</span>
        <span className="text-fg text-lg">
          {latest ? (
            <NumberTicker value={latest.v} format={format} />
          ) : (
            <span className="text-fg-subtle font-mono">—</span>
          )}
          {unit ? (
            <span className="text-fg-subtle ml-1 font-mono text-xs">
              {unit}
            </span>
          ) : null}
        </span>
      </figcaption>
      <div className="rounded-control border-line bg-raised/25 relative h-28 overflow-hidden border">
        <svg
          aria-hidden
          className="absolute inset-0 size-full"
          viewBox={`0 0 100 ${HEIGHT}`}
          preserveAspectRatio="none"
        >
          {GRID_LINES.map((ratio) => (
            <line
              key={ratio}
              x1={0}
              x2={100}
              y1={HEIGHT * ratio}
              y2={HEIGHT * ratio}
              stroke="var(--color-line)"
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
        {visible.length < 2 ? (
          <Skeleton className="absolute inset-3" />
        ) : (
          <motion.div
            key={latest?.t}
            className="absolute inset-y-0 left-0"
            style={{ width: `${(span / window) * 100}%` }}
            initial={{ x: "0%" }}
            animate={{ x: `-${100 / span}%` }}
            transition={{ duration: intervalMs / 1000, ease: "linear" }}
          >
            <svg
              role="img"
              aria-label={`${label} chart`}
              className="size-full overflow-visible"
              viewBox={`0 0 ${span} ${HEIGHT}`}
              preserveAspectRatio="none"
            >
              <defs>
                <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.22} />
                  <stop offset="100%" stopColor={color} stopOpacity={0} />
                </linearGradient>
              </defs>
              <path d={area} fill={`url(#${gradientId})`} />
              <path
                d={line}
                fill="none"
                stroke={color}
                strokeWidth={1.5}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {groups.map((group) => {
              const tones = MARKER_TONES[group.tone];
              const left =
                group.side === "right" ? group.x : group.x - group.room;
              const list = (
                <ul className="flex flex-col gap-0.5">
                  {group.markers.map((marker) => (
                    <li
                      key={marker.id}
                      className={cn(
                        "font-mono",
                        marker.tone === "danger" && "text-danger",
                      )}
                    >
                      {marker.label}
                    </li>
                  ))}
                </ul>
              );
              const name = group.markers
                .map((marker) => marker.label)
                .join(", ");
              return (
                <div
                  key={group.id}
                  className="pointer-events-none absolute inset-y-0"
                  style={{
                    left: `${(left / span) * 100}%`,
                    width: `${(group.room / span) * 100}%`,
                  }}
                >
                  <span
                    className={cn(
                      "absolute inset-y-0 w-px",
                      group.side === "right" ? "left-0" : "right-0",
                      tones.line,
                    )}
                  />
                  <Tooltip content={list}>
                    <button
                      type="button"
                      aria-label={name}
                      className={cn(
                        "rounded-chip focus-visible:outline-ion pointer-events-auto absolute cursor-default outline-none focus-visible:outline-2 focus-visible:-outline-offset-2",
                        group.side === "right" ? "left-0" : "right-0",
                        group.text === null
                          ? cn(
                              "inset-y-0 w-3",
                              group.side === "right"
                                ? "-translate-x-1/2"
                                : "translate-x-1/2",
                            )
                          : "top-6 max-w-full truncate px-1 font-mono text-xs whitespace-nowrap",
                        tones.label,
                      )}
                    >
                      {group.text}
                    </button>
                  </Tooltip>
                </div>
              );
            })}
          </motion.div>
        )}
        <span className="text-fg-subtle pointer-events-none absolute top-1.5 left-2 font-mono text-[0.6875rem]">
          {format(high)}
        </span>
        <span className="text-fg-subtle pointer-events-none absolute bottom-1.5 left-2 font-mono text-[0.6875rem]">
          {format(low)}
        </span>
      </div>
    </figure>
  );
}
