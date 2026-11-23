import type { CloudClient, CloudResponse } from "~/providers/hetzner/client";

type RawPricing = CloudResponse<"/pricing">["pricing"];
interface RawAmount {
  net: string;
  gross: string;
}

// Hetzner sends prices as decimal strings. The strings are exact. The cents are rounded half up.
export interface Amount {
  net: string;
  gross: string;
  netCents: number;
  grossCents: number;
}

export interface LocationPrice {
  location: string;
  hourly: Amount;
  monthly: Amount;
}

export type TrafficLocationPrice = LocationPrice & {
  includedTrafficBytes: number;
  perTbTraffic: Amount;
};

export interface Pricing {
  currency: string;
  vatRate: string;
  serverTypes: { id: number; name: string; prices: TrafficLocationPrice[] }[];
  loadBalancerTypes: {
    id: number;
    name: string;
    prices: TrafficLocationPrice[];
  }[];
  primaryIps: { type: "ipv4" | "ipv6"; prices: LocationPrice[] }[];
  floatingIps: {
    type: "ipv4" | "ipv6";
    prices: { location: string; monthly: Amount }[];
  }[];
  // Per-GB prices round badly to whole cents. Use decimalToCents(amount.net, sizeGb) for totals.
  volumePerGbMonth: Amount;
  imagePerGbMonth: Amount;
  // Backups cost this percentage of the server price.
  backupPercentage: string;
}

const DECIMAL = /^(-?)(\d+)(?:\.(\d+))?$/;
const SCALE_DIGITS = 10;

// Converts a decimal amount in euros, times an integer quantity, to whole cents without float error.
export function decimalToCents(value: string, quantity = 1): number {
  const match = DECIMAL.exec(value.trim());
  if (!match || !Number.isInteger(quantity)) {
    throw new Error(`Invalid price amount: ${value} x ${quantity}`);
  }
  const [, sign = "", whole = "0", fraction = ""] = match;
  const scaled = BigInt(
    whole + fraction.padEnd(SCALE_DIGITS, "0").slice(0, SCALE_DIGITS),
  );
  const total = scaled * BigInt(quantity);
  const centUnit = 10n ** BigInt(SCALE_DIGITS - 2);
  const cents = (total + centUnit / 2n) / centUnit;
  return Number(sign === "-" ? -cents : cents);
}

function toAmount(raw: RawAmount): Amount {
  return {
    net: raw.net,
    gross: raw.gross,
    netCents: decimalToCents(raw.net),
    grossCents: decimalToCents(raw.gross),
  };
}

function toTrafficPrices(
  prices: RawPricing["server_types"][number]["prices"],
): TrafficLocationPrice[] {
  return prices.map((price) => ({
    location: price.location,
    hourly: toAmount(price.price_hourly),
    monthly: toAmount(price.price_monthly),
    includedTrafficBytes: price.included_traffic,
    perTbTraffic: toAmount(price.price_per_tb_traffic),
  }));
}

// Primary IPv6 is free, and /pricing lists only IPv4. Each IPv4 location gets a zero IPv6 price.
function withFreeIpv6(
  primaryIps: Pricing["primaryIps"],
): Pricing["primaryIps"] {
  if (primaryIps.some((ip) => ip.type === "ipv6")) return primaryIps;
  const zero = toAmount({ net: "0", gross: "0" });
  const ipv4 = primaryIps.find((ip) => ip.type === "ipv4");
  const prices = (ipv4?.prices ?? []).map((price) => ({
    location: price.location,
    hourly: zero,
    monthly: zero,
  }));
  return [...primaryIps, { type: "ipv6", prices }];
}

export function toPricing(raw: RawPricing): Pricing {
  return {
    currency: raw.currency,
    vatRate: raw.vat_rate,
    serverTypes: raw.server_types.map((type) => ({
      id: type.id,
      name: type.name,
      prices: toTrafficPrices(type.prices),
    })),
    loadBalancerTypes: raw.load_balancer_types.map((type) => ({
      id: type.id,
      name: type.name,
      prices: toTrafficPrices(type.prices),
    })),
    primaryIps: withFreeIpv6(
      raw.primary_ips.map((ip) => ({
        type: ip.type,
        prices: ip.prices.map((price) => ({
          location: price.location,
          hourly: toAmount(price.price_hourly),
          monthly: toAmount(price.price_monthly),
        })),
      })),
    ),
    floatingIps: raw.floating_ips.map((ip) => ({
      type: ip.type,
      prices: ip.prices.map((price) => ({
        location: price.location,
        monthly: toAmount(price.price_monthly),
      })),
    })),
    volumePerGbMonth: toAmount(raw.volume.price_per_gb_month),
    imagePerGbMonth: toAmount(raw.image.price_per_gb_month),
    backupPercentage: raw.server_backup.percentage,
  };
}

export async function getPricing(client: CloudClient): Promise<Pricing> {
  const body = await client.get("/pricing");
  return toPricing(body.pricing);
}

export function findServerTypePrice(
  pricing: Pricing,
  serverType: string,
  location: string,
) {
  const type = pricing.serverTypes.find((entry) => entry.name === serverType);
  return type?.prices.find((price) => price.location === location) ?? null;
}

export function findPrimaryIpPrice(
  pricing: Pricing,
  type: "ipv4" | "ipv6",
  location: string,
) {
  const entry = pricing.primaryIps.find((ip) => ip.type === type);
  return entry?.prices.find((price) => price.location === location) ?? null;
}
