import type { ChartSpec } from "~/features/decks/deck";
import { cn } from "@soroi/ui";
import {
  CHART_HEIGHT,
  CHART_WIDTH,
  chartFormat,
  greyOpacity,
  spread,
} from "~/features/slides/chart-parts";
import { niceMax } from "~/features/slides/format";

const TOP = 40;
const LABELS = 64;

/** Lines over time, or a slope chart from before to after. Each line is named at its end. */
export function LineChart({
  chart,
  visible,
}: {
  chart: ChartSpec;
  visible: number;
}) {
  const format = chartFormat(chart);
  const slope = chart.type === "slope";
  const left = slope ? 420 : 8;
  const right = slope ? CHART_WIDTH - 420 : CHART_WIDTH - 300;
  const bottom = CHART_HEIGHT - LABELS;
  const values = chart.series.flatMap((series) => series.values);
  const high = Math.max(...values);
  const low = Math.min(...values);
  // Zero stays in view unless the lines sit far above it, so small changes do not look huge.
  const startsAtZero = low >= 0 && low < high * 0.5;
  const top = startsAtZero ? niceMax(high) : high + (high - low) * 0.12;
  const floor = startsAtZero
    ? 0
    : Math.min(0, low) || low - (high - low) * 0.12;
  const span = top - floor || 1;
  const x = (at: number) =>
    left +
    (chart.labels.length === 1
      ? 0
      : (at / (chart.labels.length - 1)) * (right - left));
  const y = (value: number) =>
    bottom - ((value - floor) / span) * (bottom - TOP);
  const named = chart.highlight || chart.series[0]?.name;
  const isLit = (name: string) => chart.series.length === 1 || name === named;
  const lastAt = chart.labels.length - 1;
  const endY = spread(
    chart.series.map((series) => y(series.values[lastAt] ?? 0)),
    58,
    TOP,
    bottom,
  );
  const startY = spread(
    chart.series.map((series) => y(series.values[0] ?? 0)),
    40,
    TOP,
    bottom,
  );
  const litAt = chart.series.findIndex((series) => isLit(series.name));
  const lit = chart.series[litAt];
  const peakAt = lit ? lit.values.indexOf(Math.max(...lit.values)) : -1;
  const grid = startsAtZero && !slope ? [top / 2, top] : [];
  // The lit line is drawn last, so it sits on top.
  const order = chart.series
    .map((series, at) => ({ series, at }))
    .sort(
      (a, b) => Number(isLit(a.series.name)) - Number(isLit(b.series.name)),
    );

  return (
    <svg
      viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
      className="s-chart"
      style={{ height: "100%" }}
      preserveAspectRatio="xMinYMin meet"
    >
      {grid.map((value) => (
        <g key={value}>
          <line
            x1={left}
            x2={right}
            y1={y(value)}
            y2={y(value)}
            className="c-grid"
          />
          <text x={left} y={y(value) - 10}>
            {format(value)}
          </text>
        </g>
      ))}
      {slope ? null : (
        <line x1={left} x2={right} y1={bottom} y2={bottom} className="c-axis" />
      )}
      {chart.labels.map((label, at) =>
        slope ||
        chart.labels.length <= 12 ||
        at % Math.ceil(chart.labels.length / 12) === 0 ||
        at === lastAt ? (
          <text
            key={at}
            x={x(at)}
            y={slope ? 0 : CHART_HEIGHT - 18}
            textAnchor={
              slope
                ? "middle"
                : at === 0
                  ? "start"
                  : at === lastAt
                    ? "end"
                    : "middle"
            }
            className={cn(slope && "c-label-strong")}
          >
            {label}
          </text>
        ) : null,
      )}
      {order.map(({ series, at }) => {
        const accent = isLit(series.name);
        const points = series.values
          .map((value, index) => `${x(index)},${y(value)}`)
          .join(" ");
        const hidden = at >= visible;
        return (
          <g key={at} className={cn("s-build", hidden && "is-out")}>
            <polyline
              points={points}
              pathLength={1}
              className={cn("c-line", accent && "is-accent")}
              style={accent ? undefined : { opacity: greyOpacity(at) }}
            />
            {slope ? (
              <circle
                cx={x(0)}
                cy={y(series.values[0] ?? 0)}
                r={accent ? 9 : 7}
                className={cn("c-later", accent ? "c-accent" : "c-grey")}
              />
            ) : null}
            <circle
              cx={x(lastAt)}
              cy={y(series.values[lastAt] ?? 0)}
              r={accent ? 9 : 7}
              className={cn("c-later", accent ? "c-accent" : "c-grey")}
            />
            {slope ? (
              <text
                x={x(0) - 24}
                y={(startY[at] ?? 0) + 8}
                textAnchor="end"
                className={cn("c-later", accent ? "c-accent-text" : undefined)}
              >
                {series.name}{" "}
                <tspan className={accent ? "c-accent-text" : "c-value"}>
                  {format(series.values[0] ?? 0)}
                </tspan>
              </text>
            ) : null}
            <text
              x={x(lastAt) + 24}
              y={(endY[at] ?? 0) + 8}
              className="c-later"
            >
              <tspan className={accent ? "c-accent-text c-value" : "c-value"}>
                {format(series.values[lastAt] ?? 0)}
              </tspan>
              {series.name ? (
                <tspan dx={12} className={accent ? "c-accent-text" : undefined}>
                  {series.name}
                </tspan>
              ) : null}
            </text>
          </g>
        );
      })}
      {chart.annotation && lit && peakAt >= 0 && !slope ? (
        <text
          x={x(peakAt)}
          y={y(lit.values[peakAt] ?? 0) - 26}
          textAnchor={
            peakAt === 0 ? "start" : peakAt === lastAt ? "end" : "middle"
          }
          className={cn(
            "c-later c-accent-text s-build",
            litAt >= visible && "is-out",
          )}
        >
          {chart.annotation}
        </text>
      ) : null}
    </svg>
  );
}
