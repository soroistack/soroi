// The value range a chart's axis shows. Without points it falls back to the given bounds or 0,
// never to Math.max()'s -Infinity.
export function chartRange(
  values: readonly number[],
  bounds: { min?: number; max?: number } = {},
) {
  const low = bounds.min ?? (values.length > 0 ? Math.min(...values) : 0);
  const high = bounds.max ?? (values.length > 0 ? Math.max(...values) : low);
  return { low, high, range: high - low || 1 };
}
