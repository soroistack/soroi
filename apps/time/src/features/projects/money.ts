// Prices are euro cents. One currency for every client.

export const MAX_HOURLY_RATE = 10_000_00;

const euros = new Intl.NumberFormat("en-IE", {
  style: "currency",
  currency: "EUR",
});

// "€1,234.50"
export function formatEuros(cents: number) {
  return euros.format(cents / 100);
}

// "1234.50", for CSV files that spreadsheets read as numbers.
export function plainEuros(cents: number) {
  return (cents / 100).toFixed(2);
}

// The amount of an invoice line. It uses the hours rounded as the export shows them (decimalHours),
// so hours times rate gives the same amount on the invoice.
export function amountCents(ms: number, hourlyRate: number) {
  const hundredths = Math.round(Math.max(0, ms) / 36_000);
  return Math.round((hundredths * hourlyRate) / 100);
}

// "85", "85.5" or "85,50" from a form field. Empty means no price. Undefined: not a price.
export function parseEuros(text: string): number | null | undefined {
  const value = text.trim().replace(/^€\s*/, "").replace(",", ".");
  if (!value) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(value)) return undefined;
  const cents = Math.round(Number(value) * 100);
  return cents <= MAX_HOURLY_RATE ? cents : undefined;
}
