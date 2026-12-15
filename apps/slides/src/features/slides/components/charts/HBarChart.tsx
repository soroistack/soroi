import type { ChartSpec } from "~/features/decks/deck";
import { cn } from "@soroi/ui";
import { CHART_WIDTH, chartFormat } from "~/features/slides/chart-parts";

const LABEL_WIDTH = 400;
const VALUE_ROOM = 200;

/** Ranked bars with long labels. The highlighted row is in the accent. */
export function HBarChart({ chart }: { chart: ChartSpec }) {
  const format = chartFormat(chart);
  const values = chart.series[0]?.values ?? [];
  const max = Math.max(...values, 0) || 1;
  // Few bars get thicker rows, so the chart fills its space.
  const row = Math.min(104, 520 / chart.labels.length);
  const height = chart.labels.length * row;
  const room = CHART_WIDTH - LABEL_WIDTH - VALUE_ROOM;
  const lit = (label: string) => !chart.highlight || label === chart.highlight;
  return (
    <svg
      viewBox={`0 0 ${CHART_WIDTH} ${height + 8}`}
      className="s-chart"
      style={{ maxHeight: "100%" }}
      preserveAspectRatio="xMinYMin meet"
    >
      {chart.labels.map((label, at) => {
        const value = values[at] ?? 0;
        const top = at * row + 12;
        const width = (value / max) * room;
        const strong = chart.highlight === label;
        return (
          <g key={at}>
            <text
              x={LABEL_WIDTH - 28}
              y={top + row * 0.31 + 8}
              textAnchor="end"
              className={cn(strong && "c-label-strong")}
            >
              {label}
            </text>
            <rect
              x={LABEL_WIDTH}
              y={top}
              width={width}
              height={row * 0.62}
              className={cn("c-hbar", lit(label) ? "c-accent" : "c-grey")}
            />
            <text
              x={LABEL_WIDTH + width + 18}
              y={top + row * 0.31 + 9}
              className={cn("c-later c-value", strong && "c-accent-text")}
            >
              {format(value)}
              {strong && chart.annotation ? (
                <tspan className="c-accent-text" dx={24}>
                  {chart.annotation}
                </tspan>
              ) : null}
            </text>
          </g>
        );
      })}
      <line
        x1={LABEL_WIDTH}
        x2={LABEL_WIDTH}
        y1={0}
        y2={height}
        className="c-axis"
      />
    </svg>
  );
}
