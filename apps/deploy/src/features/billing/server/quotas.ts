import type {
  QuotaLimits,
  QuotaTier,
  QuotaUsage,
  UsageKind,
} from "~/features/billing/billing";
import type { CheckResult, QuotaDelta } from "~/features/operations/operations";
import {
  isDedicatedCpuType,
  QUOTA_COUNTERS,
  QUOTA_TIERS,
} from "~/features/billing/billing";

export type QuotaOverride = {
  [K in keyof QuotaLimits]: QuotaLimits[K] | null;
};

export function quotaTierOf(hasPaidInvoice: boolean): QuotaTier {
  return hasPaidInvoice ? "established" : "starter";
}

export function effectiveLimits(
  tier: QuotaTier,
  override: QuotaOverride | null,
): QuotaLimits {
  const base = QUOTA_TIERS[tier];
  return {
    servers: override?.servers ?? base.servers,
    dedicatedCpu: override?.dedicatedCpu ?? base.dedicatedCpu,
    volumeGb: override?.volumeGb ?? base.volumeGb,
    managedDatabases: override?.managedDatabases ?? base.managedDatabases,
    primaryIpv4: override?.primaryIpv4 ?? base.primaryIpv4,
    loadBalancers: override?.loadBalancers ?? base.loadBalancers,
  };
}

// Which quota counter an open interval of each kind uses, and whether it counts its quantity or 1.
const COUNTED_KINDS: Partial<
  Record<UsageKind, { counter: keyof QuotaUsage; byQuantity: boolean }>
> = {
  server: { counter: "servers", byQuantity: false },
  volume: { counter: "volumeGb", byQuantity: true },
  database_server: { counter: "managedDatabases", byQuantity: false },
  primary_ipv4: { counter: "primaryIpv4", byQuantity: false },
  load_balancer: { counter: "loadBalancers", byQuantity: false },
};

export function usageFromOpenIntervals(
  open: readonly { kind: UsageKind; quantity: number }[],
): QuotaUsage {
  const usage: QuotaUsage = {
    servers: 0,
    volumeGb: 0,
    managedDatabases: 0,
    primaryIpv4: 0,
    loadBalancers: 0,
  };
  for (const interval of open) {
    const counted = COUNTED_KINDS[interval.kind];
    if (!counted) continue;
    usage[counted.counter] += counted.byQuantity ? interval.quantity : 1;
  }
  return usage;
}

const LIMIT_NOUNS: Record<keyof QuotaUsage, string> = {
  servers: "servers",
  volumeGb: "GB of volumes",
  managedDatabases: "managed databases",
  primaryIpv4: "primary IPv4 addresses",
  loadBalancers: "load balancers",
};

// A plan passes when every counter it raises stays within the limit. Lowering a counter always passes.
export function evaluateQuota(
  limits: QuotaLimits,
  used: QuotaUsage,
  delta: QuotaDelta | undefined,
): CheckResult {
  if (!delta) return { ok: true };
  if (delta.serverType && isDedicatedCpuType(delta.serverType)) {
    if (!limits.dedicatedCpu) {
      return {
        ok: false,
        reason:
          "Dedicated vCPU (CCX) servers unlock after your first paid invoice. Pick a shared vCPU type or ask support.",
      };
    }
  }
  for (const counter of QUOTA_COUNTERS) {
    const change = delta[counter] ?? 0;
    if (change <= 0) continue;
    if (used[counter] + change > limits[counter]) {
      return {
        ok: false,
        reason: `Quota reached: this workspace may use ${limits[counter]} ${LIMIT_NOUNS[counter]} and uses ${used[counter]}. Remove something or ask support to raise the limit.`,
      };
    }
  }
  return { ok: true };
}
