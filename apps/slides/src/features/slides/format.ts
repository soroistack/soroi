const NARROW_SPACE = " ";

/** Decimals to show for a set of values: as many as the data has, at most 2. */
export function decimalsOf(values: number[]) {
  return Math.min(
    2,
    Math.max(
      0,
      ...values.map((value) => (String(value).split(".")[1] ?? "").length),
    ),
  );
}

/** "1 240", "18.6 s", "€2.4". Thousands get a narrow space, never a comma. */
export function formatValue(
  value: number,
  options: { prefix?: string; suffix?: string; decimals?: number } = {},
) {
  const decimals = options.decimals ?? decimalsOf([value]);
  const [whole = "0", part] = Math.abs(value).toFixed(decimals).split(".");
  const grouped =
    whole.length > 3
      ? whole.replace(/\B(?=(\d{3})+(?!\d))/g, NARROW_SPACE)
      : whole;
  const sign = value < 0 ? "−" : "";
  return `${sign}${options.prefix ?? ""}${grouped}${part ? `.${part}` : ""}${options.suffix ?? ""}`;
}

/** A round top for an axis: 1, 2, 2.5 or 5 times a power of ten, at or above the largest value. */
export function niceMax(max: number) {
  if (max <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(max));
  const step = [1, 2, 2.5, 5, 10].find((factor) => factor * power >= max) ?? 10;
  return step * power;
}
