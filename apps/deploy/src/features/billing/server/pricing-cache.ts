import type { Pricing } from "~/providers/hetzner/resources/pricing";

export const PRICING_TTL_MS = 60 * 60 * 1000;

// Caches the Hetzner price list in memory. Parallel callers share one request.
export function createPricingCache(deps: {
  fetchPricing: () => Promise<Pricing>;
  now: () => number;
  ttlMs?: number;
}) {
  const ttlMs = deps.ttlMs ?? PRICING_TTL_MS;
  let cached: { pricing: Pricing; loadedAt: number } | null = null;
  let inFlight: Promise<Pricing> | null = null;

  return {
    get: async (): Promise<Pricing> => {
      if (cached && deps.now() - cached.loadedAt < ttlMs) return cached.pricing;
      inFlight ??= deps
        .fetchPricing()
        .then((pricing) => {
          cached = { pricing, loadedAt: deps.now() };
          return pricing;
        })
        .finally(() => {
          inFlight = null;
        });
      return inFlight;
    },
    clear: () => {
      cached = null;
    },
  };
}

export type PricingCache = ReturnType<typeof createPricingCache>;
