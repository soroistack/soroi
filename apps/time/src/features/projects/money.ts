// Prices are cents (minor units) of the client's currency. Every currency here has 2 decimals.
export const CURRENCIES = [
  "EUR",
  "USD",
  "GBP",
  "SEK",
  "NOK",
  "DKK",
  "CHF",
  "PLN",
  "CZK",
  "CAD",
  "AUD",
] as const;

export type Currency = (typeof CURRENCIES)[number];

export const MAX_HOURLY_RATE = 10_000_00;

const formats = new Map<string, Intl.NumberFormat>();

// "€1,234.50", "£85.00", "SEK 950.00"
export function formatMoney(cents: number, currency: string) {
  let format = formats.get(currency);
  if (!format) {
    format = new Intl.NumberFormat("en-IE", { style: "currency", currency });
    formats.set(currency, format);
  }
  return format.format(cents / 100);
}

// "1234.50", for CSV files that spreadsheets read as numbers.
export function plainAmount(cents: number) {
  return (cents / 100).toFixed(2);
}

// The amount of an invoice line. It uses the hours rounded as the export shows them (decimalHours),
// so hours times rate gives the same amount on the invoice.
export function amountCents(ms: number, hourlyRate: number) {
  const hundredths = Math.round(Math.max(0, ms) / 36_000);
  return Math.round((hundredths * hourlyRate) / 100);
}

// "85", "85.5" or "85,50" from a form field. Empty means no price. Undefined: not a price.
export function parseAmount(text: string): number | null | undefined {
  const value = text.trim().replace(",", ".");
  if (!value) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(value)) return undefined;
  const cents = Math.round(Number(value) * 100);
  return cents <= MAX_HOURLY_RATE ? cents : undefined;
}
