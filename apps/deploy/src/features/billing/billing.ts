import { z } from "zod/v4";

export const CARD_STATUSES = ["none", "active", "failed"] as const;
export const PAYMENT_STATES = ["ok", "past_due", "suspended"] as const;
export const BILLING_PERIOD_STATUSES = [
  "pending",
  "empty",
  "open",
  "paid",
  "failed",
] as const;

// One-off invoices (domains). open: finalized, not paid yet. refunded: a credit note gave it back.
export const ONE_OFF_INVOICE_STATUSES = [
  "open",
  "paid",
  "void",
  "refunded",
] as const;

// Stages of an unpaid invoice, counted from the first failed payment. See unpaidStage().
export const UNPAID_STAGES = [
  "none",
  "past_due",
  "blocked",
  "power_off",
  "delete",
] as const;

// What a ledger interval prices. Quotas count open intervals by kind.
export const USAGE_KINDS = [
  "server",
  "server_backup",
  "primary_ipv4",
  "primary_ipv6",
  "floating_ip",
  "volume",
  "load_balancer",
  "snapshot",
  "database_server",
  "storage_box",
] as const;

export type CardStatus = (typeof CARD_STATUSES)[number];
export type PaymentState = (typeof PAYMENT_STATES)[number];
export type BillingPeriodStatus = (typeof BILLING_PERIOD_STATUSES)[number];
export type OneOffInvoiceStatus = (typeof ONE_OFF_INVOICE_STATUSES)[number];
export type UnpaidStage = (typeof UNPAID_STAGES)[number];
export type UsageKind = (typeof USAGE_KINDS)[number];

export const BILLING_CURRENCY = "eur";

// The highest spend cap a user can set without an operator. Operators change it per workspace.
export const DEFAULT_CAP_CEILING_CENTS = 50_000;
export const MAX_CAP_CEILING_CENTS = 10_000_000;

export interface QuotaLimits {
  servers: number;
  // Dedicated vCPU (CCX) server types.
  dedicatedCpu: boolean;
  volumeGb: number;
  managedDatabases: number;
  primaryIpv4: number;
  loadBalancers: number;
}

export const QUOTA_TIERS = {
  // Every new workspace.
  starter: {
    servers: 3,
    dedicatedCpu: false,
    volumeGb: 200,
    managedDatabases: 1,
    primaryIpv4: 2,
    loadBalancers: 1,
  },
  // After the first paid invoice.
  established: {
    servers: 10,
    dedicatedCpu: true,
    volumeGb: 1000,
    managedDatabases: 3,
    primaryIpv4: 10,
    loadBalancers: 3,
  },
} as const satisfies Record<string, QuotaLimits>;

export type QuotaTier = keyof typeof QUOTA_TIERS;

export type QuotaUsage = Omit<QuotaLimits, "dedicatedCpu">;

export const QUOTA_COUNTERS = [
  "servers",
  "volumeGb",
  "managedDatabases",
  "primaryIpv4",
  "loadBalancers",
] as const satisfies readonly (keyof QuotaUsage)[];

export const QUOTA_LABELS: Record<keyof QuotaLimits, string> = {
  servers: "Servers",
  dedicatedCpu: "Dedicated vCPU servers",
  volumeGb: "Volume storage (GB)",
  managedDatabases: "Managed databases",
  primaryIpv4: "Primary IPv4 addresses",
  loadBalancers: "Load balancers",
};

const quotaCount = z.int().min(0).max(100_000);

// Null clears the override, so the tier limit applies again.
export const quotaOverrideInput = z.object({
  workspaceId: z.uuid(),
  servers: quotaCount.nullable(),
  dedicatedCpu: z.boolean().nullable(),
  volumeGb: quotaCount.nullable(),
  managedDatabases: quotaCount.nullable(),
  primaryIpv4: quotaCount.nullable(),
  loadBalancers: quotaCount.nullable(),
});

export type QuotaOverrideInput = z.infer<typeof quotaOverrideInput>;

const cents = z.int("Enter a whole number of cents.").min(0);

export const setSpendCapInput = z.object({ spendCapCents: cents });

export const setSpendLimitsInput = z.object({
  workspaceId: z.uuid(),
  spendCapCents: cents,
  capCeilingCents: cents.max(MAX_CAP_CEILING_CENTS),
});

// Server types whose name starts with "ccx" have dedicated vCPUs.
export function isDedicatedCpuType(serverType: string) {
  return serverType.toLowerCase().startsWith("ccx");
}
