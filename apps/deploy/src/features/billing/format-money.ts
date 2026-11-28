const euros = new Intl.NumberFormat("en-IE", {
  style: "currency",
  currency: "EUR",
});

const preciseEuros = new Intl.NumberFormat("en-IE", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 5,
});

export function formatCents(cents: number) {
  return euros.format(cents / 100);
}

// Hourly prices are below a cent, so they keep up to 5 decimals.
export function formatHourlyMillicents(millicents: number) {
  return `${preciseEuros.format(millicents / 100_000)}/h`;
}
