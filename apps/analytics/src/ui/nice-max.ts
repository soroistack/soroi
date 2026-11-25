// The top of a chart axis: four gridlines with round labels, just above `value`.
export function niceMax(value: number) {
  if (value <= 4) return 4;
  const tick = value / 4;
  const magnitude = 10 ** Math.floor(Math.log10(tick));
  const steps = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  const step = steps.find((s) => s * magnitude >= tick) ?? 10;
  return step * magnitude * 4;
}
