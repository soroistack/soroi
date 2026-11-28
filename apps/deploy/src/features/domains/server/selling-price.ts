import type { Money } from "~/providers/registrar/capabilities";

export interface DomainPricing {
  // Euros per US dollar.
  usdEurRate: number;
  markupPct: number;
  fixedCents: number;
}

// Registrar cost in EUR, plus the percentage markup, plus the fixed markup, rounded up to whole cents.
// Integer maths: the rate in millionths and the percentage in basis points, so 0.93 × 1108 never
// rounds the wrong way through floating point.
export function sellingCents(cost: Money, pricing: DomainPricing) {
  const rateMicros = BigInt(
    Math.round((cost.currency === "USD" ? pricing.usdEurRate : 1) * 1_000_000),
  );
  const basisPoints = BigInt(10_000 + Math.round(pricing.markupPct * 100));
  const scaled = BigInt(cost.cents) * rateMicros * basisPoints;
  const divisor = 1_000_000n * 10_000n;
  const withMarkup = (scaled + divisor - 1n) / divisor;
  return Number(withMarkup) + pricing.fixedCents;
}

// A cost in euro cents, rounded up. For balances and operator views.
export function eurCents(amount: Money, usdEurRate: number) {
  return sellingCents(amount, { usdEurRate, markupPct: 0, fixedCents: 0 });
}
