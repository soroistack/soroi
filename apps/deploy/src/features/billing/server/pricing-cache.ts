import type { Pricing } from "~/providers/hetzner/resources/pricing";
import type { StorageBoxType } from "~/providers/hetzner/resources/storage-boxes";

export const PRICING_TTL_MS = 60 * 60 * 1000;

// Caches the Hetzner price list in memory. Parallel callers share one request.
// Storage Box prices come with the Storage Box types, so that list uses its own cache.
export function createPricingCache<T = Pricing>(deps: {
  fetchPricing: () => Promise<T>;
  now: () => number;
  ttlMs?: number;
}) {
  const ttlMs = deps.ttlMs ?? PRICING_TTL_MS;
  let cached: { pricing: T; loadedAt: number } | null = null;
  let inFlight: Promise<T> | null = null;

  return {
    get: async (): Promise<T> => {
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

export type PricingCache = ReturnType<typeof createPricingCache<Pricing>>;
export type StorageBoxTypeCache = ReturnType<
  typeof createPricingCache<StorageBoxType[]>
>;
