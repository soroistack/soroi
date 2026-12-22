import type { ChartSpec } from "~/features/decks/deck";
import { decimalsOf, formatValue } from "~/features/slides/format";

export const CHART_WIDTH = 1680;
export const CHART_HEIGHT = 560;

/** Formats every value of a chart with the same number of decimals. */
export function chartFormat(chart: ChartSpec) {
  const decimals = decimalsOf(chart.series.flatMap((series) => series.values));
  return (value: number) =>
    formatValue(value, {
      prefix: chart.prefix,
      suffix: chart.suffix,
      decimals,
    });
}

/** Grey for the parts that are not highlighted. Neighbours get different shades. */
export const greyOpacity = (at: number) => [1, 0.7, 0.45][at % 3];

/** Moves label positions apart so no two are closer than `gap`, keeping their order. */
export function spread(
  positions: number[],
  gap: number,
  min: number,
  max: number,
) {
  const order = positions
    .map((value, at) => ({ value, at }))
    .sort((a, b) => a.value - b.value);
  for (let i = 1; i < order.length; i++) {
    order[i]!.value = Math.max(order[i]!.value, order[i - 1]!.value + gap);
  }
  const overflow = (order.at(-1)?.value ?? 0) - max;
  if (overflow > 0) for (const item of order) item.value -= overflow;
  for (let i = 0; i < order.length; i++)
    order[i]!.value = Math.max(order[i]!.value, min + i * gap);
  const result = [...positions];
  for (const item of order) result[item.at] = item.value;
  return result;
}
