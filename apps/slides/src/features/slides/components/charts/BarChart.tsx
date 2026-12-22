import type { ChartSpec } from "~/features/decks/deck";
import { cn } from "@soroi/ui";
import {
  CHART_HEIGHT,
  CHART_WIDTH,
  chartFormat,
  greyOpacity,
  spread,
} from "~/features/slides/chart-parts";

const TOP = 56;
const LABELS = 64;

/** Columns, one series or stacked. Bars start at zero; values sit on top of the bars. */
export function BarChart({
  chart,
  visible,
}: {
  chart: ChartSpec;
  visible: number;
}) {
  const format = chartFormat(chart);
  const stacked = chart.type === "stacked";
  const series = stacked ? chart.series : chart.series.slice(0, 1);
  const right = stacked ? 260 : 0;
  const plotWidth = CHART_WIDTH - right;
  const bottom = CHART_HEIGHT - LABELS;
  const slot = plotWidth / chart.labels.length;
  const barWidth = Math.min(slot * 0.58, 220);
  const totals = chart.labels.map((_, at) =>
    series.reduce((sum, item) => sum + (item.values[at] ?? 0), 0),
  );
  const max = Math.max(...totals, 0) || 1;
  const y = (value: number) => bottom - (value / max) * (bottom - TOP);
  const litLabel = stacked ? "" : chart.highlight;
  const lit = (label: string) => !litLabel || label === litLabel;
  const lastAt = chart.labels.length - 1;
  const lastX = slot * lastAt + (slot + barWidth) / 2;
  let base = 0;
  const lastSegments = series.map((item) => {
    const value = item.values[lastAt] ?? 0;
    const middle = y(base + value / 2);
    base += value;
    return middle;
  });
  const nameY = spread(lastSegments, 34, TOP, bottom);
  const highlightAt = chart.labels.indexOf(litLabel);

  return (
    <svg
      viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
      className="s-chart"
      style={{ height: "100%" }}
      preserveAspectRatio="xMinYMin meet"
    >
      {chart.labels.map((label, at) => {
        const x = slot * at + (slot - barWidth) / 2;
        let stack = 0;
        return (
          <g key={at}>
            {series.map((item, index) => {
              const value = item.values[at] ?? 0;
              const top = y(stack + value);
              const height = y(stack) - top;
              stack += value;
              const accent = stacked
                ? item.name === chart.highlight ||
                  (!chart.highlight && index === 0)
                : lit(label);
              return (
                <rect
                  key={index}
                  x={x}
                  y={top}
                  width={barWidth}
                  height={Math.max(0, height - (stacked && index > 0 ? 3 : 0))}
                  className={cn(
                    "c-bar",
                    accent ? "c-accent" : "c-grey",
                    stacked && "s-build",
                    stacked && index >= visible && "is-out",
                  )}
                  style={
                    !accent && stacked
                      ? { opacity: greyOpacity(index) }
                      : undefined
                  }
                />
              );
            })}
            <text
              x={x + barWidth / 2}
              y={y(totals[at] ?? 0) - 16}
              textAnchor="middle"
              className={cn(
                "c-later",
                lit(label) && litLabel ? "c-value c-accent-text" : "c-value",
              )}
            >
              {format(totals[at] ?? 0)}
            </text>
            <text
              x={x + barWidth / 2}
              y={CHART_HEIGHT - 18}
              textAnchor="middle"
              className={cn(litLabel === label && "c-label-strong")}
            >
              {label}
            </text>
          </g>
        );
      })}
      <line x1={0} x2={plotWidth} y1={bottom} y2={bottom} className="c-axis" />
      {stacked
        ? series.map((item, index) => (
            <text
              key={index}
              x={lastX + 20}
              y={(nameY[index] ?? 0) + 8}
              className={cn(
                "c-later s-build",
                item.name === chart.highlight
                  ? "c-accent-text"
                  : "c-label-strong",
                index >= visible && "is-out",
              )}
            >
              {item.name}
            </text>
          ))
        : null}
      {chart.annotation && highlightAt >= 0 ? (
        <text
          x={
            highlightAt === lastAt
              ? slot * highlightAt + (slot - barWidth) / 2 - 20
              : slot * highlightAt + (slot + barWidth) / 2 + 20
          }
          y={y(totals[highlightAt] ?? 0) + 30}
          textAnchor={highlightAt === lastAt ? "end" : "start"}
          className="c-later c-accent-text"
        >
          {chart.annotation}
        </text>
      ) : null}
    </svg>
  );
}
