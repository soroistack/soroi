// Amounts are integers in the currency's minor unit (cents for EUR, yen for JPY).

export const CURRENCIES = [
  "EUR",
  "USD",
  "GBP",
  "SEK",
  "NOK",
  "DKK",
  "PLN",
  "CZK",
  "HUF",
  "CHF",
  "JPY",
  "CAD",
  "AUD",
  "TRY",
  "UAH",
] as const;

export const MAX_AMOUNT = 1_000_000_000_00;

export function currencyDigits(currency: string) {
  return (
    new Intl.NumberFormat("en", {
      style: "currency",
      currency,
    }).resolvedOptions().maximumFractionDigits ?? 2
  );
}

// A fixed locale keeps the server render and the browser render the same.
export function formatMoney(minor: number, currency: string) {
  const digits = currencyDigits(currency);
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    minimumFractionDigits: digits,
  }).format(minor / 10 ** digits);
}

// For input fields: "12.50", no currency sign and no thousands separators.
export function amountText(minor: number, currency: string) {
  const digits = currencyDigits(currency);
  return (minor / 10 ** digits).toFixed(digits);
}

function parseNumber(text: string): number | null {
  let value = text.replace(/[\s ']/g, "");
  if (!value) return null;
  const commas = value.split(",").length - 1;
  const dots = value.split(".").length - 1;
  const grouped = (text: string, group: string) =>
    new RegExp(`^\\d{1,3}(\\${group}\\d{3})+$`).test(text);
  if (commas && dots) {
    // "1,234.50" or "1.234,50": the last separator is the decimal point.
    const decimal = value.lastIndexOf(",") > value.lastIndexOf(".") ? "," : ".";
    const group = decimal === "," ? "." : ",";
    const [whole = "", fraction = "", ...rest] = value.split(decimal);
    if (rest.length || !grouped(whole, group)) return null;
    value = `${whole.split(group).join("")}.${fraction}`;
  } else if (commas === 1) {
    value = value.replace(",", ".");
  } else if (commas > 1 || dots > 1) {
    const group = commas ? "," : ".";
    if (!grouped(value, group)) return null;
    value = value.split(group).join("");
  }
  if (!/^\d*\.?\d*$/.test(value) || value === ".") return null;
  return Number(value);
}

// Reads what a person typed, like "12,50" or "1 234.5". A "+" adds parts: "8.40+3.10".
// Returns null for text that is not an amount, or for an amount of zero or less.
export function parseAmount(text: string, currency: string): number | null {
  const digits = currencyDigits(currency);
  const parts = text.split("+");
  let sum = 0;
  for (const part of parts) {
    const value = parseNumber(part);
    if (value === null) return null;
    sum += Math.round(value * 10 ** digits);
  }
  if (sum <= 0 || sum > MAX_AMOUNT) return null;
  return sum;
}

// Percent and share values: plain numbers with up to 4 decimals.
export function parseWeight(text: string): number | null {
  const value = parseNumber(text);
  if (value === null || value < 0) return null;
  return Math.round(value * 10_000) / 10_000;
}
