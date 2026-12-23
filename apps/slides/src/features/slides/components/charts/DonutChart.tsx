import type { ChartSpec } from "~/features/decks/deck";
import { cn } from "@soroi/ui";
import {
  CHART_HEIGHT,
  CHART_WIDTH,
  greyOpacity,
} from "~/features/slides/chart-parts";
import { formatValue } from "~/features/slides/format";

const CENTER = CHART_HEIGHT / 2;
const RADIUS = 210;
const GAP = 0.012;

function arc(from: number, to: number) {
  const point = (turn: number) => {
    const angle = turn * 2 * Math.PI - Math.PI / 2;
    return `${CENTER + RADIUS * Math.cos(angle)} ${CENTER + RADIUS * Math.sin(angle)}`;
  };
  return `M ${point(from)} A ${RADIUS} ${RADIUS} 0 ${to - from > 0.5 ? 1 : 0} 1 ${point(to)}`;
}

/** Two or three parts of one whole. Each part is named with its share next to the ring. */
export function DonutChart({ chart }: { chart: ChartSpec }) {
  const values = chart.series[0]?.values ?? [];
  const total = values.reduce((sum, value) => sum + value, 0) || 1;
  const lit = (label: string, at: number) =>
    chart.highlight ? label === chart.highlight : at === 0;
  let start = 0;
  return (
    <svg
      viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
      className="s-chart"
      style={{ height: "100%" }}
      preserveAspectRatio="xMinYMin meet"
    >
      {chart.labels.map((label, at) => {
        const share = (values[at] ?? 0) / total;
        const from = start + GAP / 2;
        const to = start + share - GAP / 2;
        start += share;
        const accent = lit(label, at);
        return (
          <path
            key={at}
            d={arc(from, Math.max(from, to))}
            pathLength={1}
            strokeWidth={72}
            className={cn("c-ring", accent && "is-accent")}
            style={accent ? undefined : { opacity: greyOpacity(at) }}
          />
        );
      })}
      {chart.labels.map((label, at) => {
        const share = ((values[at] ?? 0) / total) * 100;
        const accent = lit(label, at);
        const top = CENTER - ((chart.labels.length - 1) * 150) / 2 + at * 150;
        return (
          <g key={at} className="c-later">
            <text
              x={CHART_HEIGHT + 140}
              y={top + 10}
              style={{ fontSize: 72, fontWeight: 600 }}
              className={accent ? "c-accent-text" : "c-value"}
            >
              {formatValue(share, {
                decimals: share < 10 ? 1 : 0,
                suffix: "%",
              })}
            </text>
            <text
              x={CHART_HEIGHT + 440}
              y={top}
              className={cn(accent && "c-label-strong")}
              style={{ fontSize: 30 }}
            >
              {label}
            </text>
            <text x={CHART_HEIGHT + 440} y={top + 34}>
              {formatValue(values[at] ?? 0, {
                prefix: chart.prefix,
                suffix: chart.suffix,
              })}
              {accent && chart.annotation ? ` · ${chart.annotation}` : ""}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
