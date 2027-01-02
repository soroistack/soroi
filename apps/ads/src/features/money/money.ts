// Amounts are whole cents. One workspace uses one currency for every ad account.
export const CURRENCIES = [
  "EUR",
  "USD",
  "GBP",
  "SEK",
  "NOK",
  "DKK",
  "PLN",
] as const;
export type Currency = (typeof CURRENCIES)[number];

// `whole` drops the cents, for forecasts and budgets. Without it, amounts from 1 000 up show no
// cents. `whole: false` always shows them.
export function formatMoney(
  cents: number,
  currency: string,
  options: { whole?: boolean } = {},
) {
  const whole = options.whole ?? Math.abs(cents) >= 100_000;
  return new Intl.NumberFormat("en-IE", {
    style: "currency",
    currency,
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(cents / 100);
}

// "12.5" or "12,50" in a field becomes 1250. Null when it is not an amount.
export function parseMoney(text: string): number | null {
  const clean = text.replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}

export function formatCount(value: number) {
  return new Intl.NumberFormat("en-IE", { maximumFractionDigits: 1 }).format(
    value,
  );
}
