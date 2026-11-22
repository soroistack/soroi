import type { UsageKind } from "~/features/billing/billing";
import type { Amount, Pricing } from "~/providers/hetzner/resources/pricing";
import type { Server } from "~/providers/hetzner/resources/servers";
import type { StorageBoxType } from "~/providers/hetzner/resources/storage-boxes";
import { isDedicatedCpuType } from "~/features/billing/billing";
import {
  HOURS_PER_MONTH,
  sellingCents,
  sellingMillicents,
} from "~/features/billing/server/selling-price";
import { LOCATIONS } from "~/features/locations/locations";
import {
  findPrimaryIpPrice,
  findServerTypePrice,
} from "~/providers/hetzner/resources/pricing";

// One priced line of a plan. Pass it to openUsage() when the resource exists.
export interface QuoteLine {
  kind: UsageKind;
  label: string;
  quantity: number;
  monthlyCents: number;
  // Rounded up to a whole cent. For display only. Accrual uses hourlyMillicents.
  hourlyCents: number;
  hourlyMillicents: number;
}

export interface Quote {
  lines: QuoteLine[];
  monthlyCents: number;
}

export interface QuoteCatalog {
  pricing: Pricing;
  markupBasisPoints: number;
}

export interface ServerQuoteInput {
  serverType: string;
  location: string;
  primaryIpv4: boolean;
  primaryIpv6: boolean;
  backups: boolean;
}

// What a running server is billed for: its type, its primary IPs and its backups.
export function serverQuoteInput(server: Server): ServerQuoteInput {
  return {
    serverType: server.serverType.name,
    location: server.location,
    primaryIpv4: server.ipv4 !== null,
    primaryIpv6: server.ipv6 !== null,
    backups: server.backupWindow !== null,
  };
}

function cityOf(location: string) {
  return LOCATIONS.find((entry) => entry.code === location)?.city ?? location;
}

function missingPrice(what: string): never {
  throw new Error(`There is no price for ${what}.`);
}

function line(
  catalog: Pick<QuoteCatalog, "markupBasisPoints">,
  input: {
    kind: UsageKind;
    label: string;
    quantity?: number;
    monthly: Amount;
    // Without an hourly price, the hourly price is the monthly price over 730 hours.
    hourly: Amount | null;
    percent?: string;
    // The per-unit price is multiplied by the quantity.
    perUnit?: boolean;
  },
): QuoteLine {
  const markup = catalog.markupBasisPoints;
  const quantity = input.quantity ?? 1;
  const factor = {
    quantity: input.perUnit ? quantity : 1,
    percent: input.percent,
  };
  const hourlyMillicents = input.hourly
    ? sellingMillicents(input.hourly.net, markup, factor)
    : sellingMillicents(input.monthly.net, markup, {
        ...factor,
        divisor: HOURS_PER_MONTH,
      });
  return {
    kind: input.kind,
    label: input.label,
    quantity,
    monthlyCents: sellingCents(input.monthly.net, markup, factor),
    hourlyCents: Math.ceil(hourlyMillicents / 1000),
    hourlyMillicents,
  };
}

export function toQuote(lines: QuoteLine[]): Quote {
  return {
    lines,
    monthlyCents: lines.reduce((sum, entry) => sum + entry.monthlyCents, 0),
  };
}

function primaryIpLine(
  catalog: QuoteCatalog,
  type: "ipv4" | "ipv6",
  location: string,
) {
  const price =
    findPrimaryIpPrice(catalog.pricing, type, location) ??
    missingPrice(`a primary ${type} in ${location}`);
  return line(catalog, {
    kind: type === "ipv4" ? "primary_ipv4" : "primary_ipv6",
    label: `Primary ${type === "ipv4" ? "IPv4" : "IPv6"} in ${cityOf(location)}`,
    monthly: price.monthly,
    hourly: price.hourly,
  });
}

export function buildServerQuote(
  catalog: QuoteCatalog,
  input: ServerQuoteInput,
): Quote {
  const price =
    findServerTypePrice(catalog.pricing, input.serverType, input.location) ??
    missingPrice(`server type ${input.serverType} in ${input.location}`);
  const typeLabel = input.serverType.toUpperCase();
  const city = cityOf(input.location);
  const lines = [
    line(catalog, {
      kind: "server",
      label: `${typeLabel} server in ${city}`,
      monthly: price.monthly,
      hourly: price.hourly,
    }),
  ];
  if (input.backups) {
    lines.push(
      line(catalog, {
        kind: "server_backup",
        label: `Backups for ${typeLabel} server`,
        monthly: price.monthly,
        hourly: price.hourly,
        percent: catalog.pricing.backupPercentage,
      }),
    );
  }
  if (input.primaryIpv4) {
    lines.push(primaryIpLine(catalog, "ipv4", input.location));
  }
  if (input.primaryIpv6) {
    lines.push(primaryIpLine(catalog, "ipv6", input.location));
  }
  return toQuote(lines);
}

export function buildVolumeQuote(
  catalog: QuoteCatalog,
  input: { sizeGb: number; location: string },
): Quote {
  return toQuote([
    line(catalog, {
      kind: "volume",
      label: `${input.sizeGb} GB volume in ${cityOf(input.location)}`,
      quantity: input.sizeGb,
      perUnit: true,
      monthly: catalog.pricing.volumePerGbMonth,
      hourly: null,
    }),
  ]);
}

export function buildPrimaryIpQuote(
  catalog: QuoteCatalog,
  input: { type: "ipv4" | "ipv6"; location: string },
): Quote {
  return toQuote([primaryIpLine(catalog, input.type, input.location)]);
}

export function buildFloatingIpQuote(
  catalog: QuoteCatalog,
  input: { type: "ipv4" | "ipv6"; location: string },
): Quote {
  const price =
    catalog.pricing.floatingIps
      .find((entry) => entry.type === input.type)
      ?.prices.find((entry) => entry.location === input.location) ??
    missingPrice(`a floating ${input.type} in ${input.location}`);
  return toQuote([
    line(catalog, {
      kind: "floating_ip",
      label: `Floating ${input.type === "ipv4" ? "IPv4" : "IPv6"} in ${cityOf(input.location)}`,
      monthly: price.monthly,
      hourly: null,
    }),
  ]);
}

export function buildLoadBalancerQuote(
  catalog: QuoteCatalog,
  input: { type: string; location: string },
): Quote {
  const price =
    catalog.pricing.loadBalancerTypes
      .find((entry) => entry.name === input.type)
      ?.prices.find((entry) => entry.location === input.location) ??
    missingPrice(`load balancer type ${input.type} in ${input.location}`);
  return toQuote([
    line(catalog, {
      kind: "load_balancer",
      label: `${input.type.toUpperCase()} load balancer in ${cityOf(input.location)}`,
      monthly: price.monthly,
      hourly: price.hourly,
    }),
  ]);
}

// Hetzner bills snapshots per started GB.
export function buildSnapshotQuote(
  catalog: QuoteCatalog,
  input: { sizeGb: number },
): Quote {
  const sizeGb = Math.max(1, Math.ceil(input.sizeGb));
  return toQuote([
    line(catalog, {
      kind: "snapshot",
      label: `Snapshot (${sizeGb} GB)`,
      quantity: sizeGb,
      perUnit: true,
      monthly: catalog.pricing.imagePerGbMonth,
      hourly: null,
    }),
  ]);
}

export interface StorageBoxCatalog {
  storageBoxTypes: StorageBoxType[];
  markupBasisPoints: number;
}

// Hetzner bills Storage Boxes monthly. Dokkr bills them hourly, capped at the monthly price.
// The setup fee is left out. Dokkr does not charge one.
export function buildStorageBoxQuote(
  catalog: StorageBoxCatalog,
  input: { type: string; location: string },
): Quote {
  const type = catalog.storageBoxTypes.find(
    (entry) => entry.name === input.type,
  );
  const price =
    type?.prices.find((entry) => entry.location === input.location) ??
    missingPrice(`Storage Box type ${input.type} in ${input.location}`);
  return toQuote([
    line(catalog, {
      kind: "storage_box",
      label: `${input.type.toUpperCase()} Storage Box in ${cityOf(input.location)}`,
      monthly: price.monthly,
      hourly: price.hourly,
    }),
  ]);
}

// Selling prices of every server type per location, for the create-server wizard.
export function buildServerTypePrices(catalog: QuoteCatalog) {
  const markup = catalog.markupBasisPoints;
  return catalog.pricing.serverTypes.map((type) => ({
    name: type.name,
    dedicatedCpu: isDedicatedCpuType(type.name),
    prices: type.prices.map((price) => ({
      location: price.location,
      monthlyCents: sellingCents(price.monthly.net, markup),
      hourlyMillicents: sellingMillicents(price.hourly.net, markup),
      includedTrafficBytes: price.includedTrafficBytes,
      perTbTrafficCents: sellingCents(price.perTbTraffic.net, markup),
    })),
  }));
}
