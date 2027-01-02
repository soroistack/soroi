import type { AuditActor } from "~/features/audit/server/service";
import type { QuotaOverrideInput } from "~/features/billing/billing";
import type { CostResources } from "~/features/billing/server/cost-overview";
import type { OpenUsageInput } from "~/features/billing/server/ledger";
import type {
  PricingCache,
  StorageBoxTypeCache,
} from "~/features/billing/server/pricing-cache";
import type { QuotaOverride } from "~/features/billing/server/quotas";
import type {
  QuoteCatalog,
  ServerQuoteInput,
} from "~/features/billing/server/quote";
import type { CheckResult, QuotaDelta } from "~/features/operations/operations";
import type { DbOrTx } from "~/platform/db";
import { eq } from "drizzle-orm";
import { recordEvent } from "~/features/audit/server/service";
import {
  hasPaidInvoice,
  readAccountBilling,
} from "~/features/billing/server/account-billing";
import { buildCostOverview } from "~/features/billing/server/cost-overview";
import {
  changeUsage as changeLedgerUsage,
  listOpenUsage,
  openUsage as openLedgerUsage,
  projectedMonth,
} from "~/features/billing/server/ledger";
import {
  platformBillingOverview,
  workspaceBillingSummaries,
} from "~/features/billing/server/operator-overview";
import {
  loadQuoteCatalog,
  loadStorageBoxCatalog,
} from "~/features/billing/server/pricing";
import {
  effectiveLimits,
  evaluateQuota,
  quotaTierOf,
  usageFromOpenIntervals,
} from "~/features/billing/server/quotas";
import {
  buildFloatingIpQuote,
  buildLoadBalancerQuote,
  buildPrimaryIpQuote,
  buildServerQuote,
  buildServerTypePrices,
  buildSnapshotQuote,
  buildStorageBoxQuote,
  buildVolumeQuote,
} from "~/features/billing/server/quote";
import { WorkspaceQuotaOverride } from "~/features/billing/server/schema";
import { markupToBasisPoints } from "~/features/billing/server/selling-price";
import { decideSpendCap } from "~/features/billing/server/spend-cap";
import {
  getWorkspaceBilling,
  updateWorkspaceBilling,
} from "~/features/billing/server/workspace-billing";
import { unpaidStage } from "~/features/billing/unpaid-stage";
import { env } from "~/platform/env";

// Ledger: features call these from their operation's execute().
export {
  closeUsage,
  closeUsageForGoneResources,
  monthToDate,
  projectedMonth,
} from "~/features/billing/server/ledger";
export type {
  OpenUsageInput,
  UsageLine,
} from "~/features/billing/server/ledger";
export type { Quote, QuoteLine } from "~/features/billing/server/quote";
export type {
  CostOverview,
  CostResources,
} from "~/features/billing/server/cost-overview";
export { serverQuoteInput } from "~/features/billing/server/quote";
// Unpaid invoice policy: the servers feature powers off and deletes these workspaces.
export {
  workspacesDueForDeletion,
  workspacesDueForPowerOff,
} from "~/features/billing/server/unpaid-policy";
export { getWorkspaceBilling } from "~/features/billing/server/workspace-billing";
export { accountBillingUrl } from "~/features/billing/server/account-client";
export type { ChargeGateway } from "~/features/billing/server/account-client";

interface WorkspaceRef {
  id: string;
  name: string;
}

function currentMarkupBasisPoints() {
  return markupToBasisPoints(env.DOKKR_MARKUP_PCT);
}

// Starts billing a resource. The interval also keeps Hetzner's net price for the operator margin.
export function openUsage(db: DbOrTx, input: OpenUsageInput) {
  return openLedgerUsage(db, {
    ...input,
    markupBasisPoints: currentMarkupBasisPoints(),
  });
}

// Re-prices a resource, e.g. after a resize.
export function changeUsage(db: DbOrTx, input: OpenUsageInput) {
  return changeLedgerUsage(db, {
    ...input,
    markupBasisPoints: currentMarkupBasisPoints(),
  });
}

// Superadmin only: platform revenue, margin and payment state. It holds net costs.
export function getPlatformBillingOverview(db: DbOrTx, now = new Date()) {
  return platformBillingOverview(db, {
    now,
    markupBasisPoints: currentMarkupBasisPoints(),
  });
}

export function getWorkspaceBillingSummaries(
  db: DbOrTx,
  workspaceIds: string[],
  now = new Date(),
) {
  return workspaceBillingSummaries(db, workspaceIds, now);
}

function workspaceSubject(workspace: WorkspaceRef) {
  return {
    type: "workspace" as const,
    id: workspace.id,
    label: workspace.name,
  };
}

// Quotes: features call these in their operation's plan() and put the result in PlanDraft.cost.
// Each throws when Hetzner has no price for the input. Check availability before quoting.
async function withCatalog<T>(
  build: (catalog: QuoteCatalog) => T,
  cache?: PricingCache,
) {
  return build(await loadQuoteCatalog(cache));
}

export function quoteServer(input: ServerQuoteInput, cache?: PricingCache) {
  return withCatalog((catalog) => buildServerQuote(catalog, input), cache);
}

export function quoteVolume(
  input: { sizeGb: number; location: string },
  cache?: PricingCache,
) {
  return withCatalog((catalog) => buildVolumeQuote(catalog, input), cache);
}

export function quotePrimaryIp(
  input: { type: "ipv4" | "ipv6"; location: string },
  cache?: PricingCache,
) {
  return withCatalog((catalog) => buildPrimaryIpQuote(catalog, input), cache);
}

export function quoteFloatingIp(
  input: { type: "ipv4" | "ipv6"; location: string },
  cache?: PricingCache,
) {
  return withCatalog((catalog) => buildFloatingIpQuote(catalog, input), cache);
}

export function quoteLoadBalancer(
  input: { type: string; location: string },
  cache?: PricingCache,
) {
  return withCatalog(
    (catalog) => buildLoadBalancerQuote(catalog, input),
    cache,
  );
}

export function quoteSnapshot(input: { sizeGb: number }, cache?: PricingCache) {
  return withCatalog((catalog) => buildSnapshotQuote(catalog, input), cache);
}

// Prices come from the Storage Box types of the Hetzner API, not from Cloud /pricing.
export async function quoteStorageBox(
  input: { type: string; location: string },
  cache?: StorageBoxTypeCache,
) {
  return buildStorageBoxQuote(await loadStorageBoxCatalog(cache), input);
}

// Selling prices of every Storage Box type per location. Excludes VAT and the markup.
export async function storageBoxTypePrices(cache?: StorageBoxTypeCache) {
  const catalog = await loadStorageBoxCatalog(cache);
  return catalog.storageBoxTypes.map((type) => ({
    name: type.name,
    description: type.description,
    sizeBytes: type.sizeBytes,
    snapshotLimit: type.snapshotLimit,
    subaccountsLimit: type.subaccountsLimit,
    deprecated: type.deprecation !== null,
    prices: type.prices.map((price) => ({
      location: price.location,
      monthlyCents:
        buildStorageBoxQuote(catalog, {
          type: type.name,
          location: price.location,
        }).lines[0]?.monthlyCents ?? 0,
    })),
  }));
}

// The monthly cost of the given resources at today's prices. Excludes VAT.
// Throws when the price list cannot be loaded.
export function priceCostOverview(
  resources: CostResources,
  cache?: PricingCache,
) {
  return withCatalog((catalog) => buildCostOverview(catalog, resources), cache);
}

// The monthly price of one server type in one location, with its primary IPv4 and IPv6.
export function priceServerType(
  input: { serverType: string; location: string },
  cache?: PricingCache,
) {
  return withCatalog(
    (catalog) =>
      buildServerQuote(catalog, {
        ...input,
        primaryIpv4: true,
        primaryIpv6: true,
        backups: false,
      }).monthlyCents,
    cache,
  );
}

// Selling prices for the UI. Excludes VAT. Never includes net prices or the markup.
export function sellingPrices(cache?: PricingCache) {
  return withCatalog(
    (catalog) => ({
      currency: catalog.pricing.currency,
      serverTypes: buildServerTypePrices(catalog),
      primaryIpv4: buildPrimaryIpPrices(catalog, "ipv4"),
      primaryIpv6: buildPrimaryIpPrices(catalog, "ipv6"),
      backupPercentage: catalog.pricing.backupPercentage,
    }),
    cache,
  );
}

function buildPrimaryIpPrices(catalog: QuoteCatalog, type: "ipv4" | "ipv6") {
  const entry = catalog.pricing.primaryIps.find((ip) => ip.type === type);
  return (entry?.prices ?? []).map((price) => {
    const [line] = buildPrimaryIpQuote(catalog, {
      type,
      location: price.location,
    }).lines;
    return {
      location: price.location,
      monthlyCents: line?.monthlyCents ?? 0,
      hourlyMillicents: line?.hourlyMillicents ?? 0,
    };
  });
}

async function getQuotaOverride(
  db: DbOrTx,
  workspaceId: string,
): Promise<QuotaOverride | null> {
  const [row] = await db
    .select({
      servers: WorkspaceQuotaOverride.servers,
      dedicatedCpu: WorkspaceQuotaOverride.dedicatedCpu,
      volumeGb: WorkspaceQuotaOverride.volumeGb,
      managedDatabases: WorkspaceQuotaOverride.managedDatabases,
      primaryIpv4: WorkspaceQuotaOverride.primaryIpv4,
      loadBalancers: WorkspaceQuotaOverride.loadBalancers,
    })
    .from(WorkspaceQuotaOverride)
    .where(eq(WorkspaceQuotaOverride.workspaceId, workspaceId));
  return row ?? null;
}

export async function getQuotaStatus(db: DbOrTx, workspaceId: string) {
  const [paid, override, open] = await Promise.all([
    hasPaidInvoice(workspaceId),
    getQuotaOverride(db, workspaceId),
    listOpenUsage(db, workspaceId),
  ]);
  const tier = quotaTierOf(paid);
  return {
    tier,
    override,
    limits: effectiveLimits(tier, override),
    used: usageFromOpenIntervals(open),
  };
}

// The quota guard of the operations engine.
export async function checkPlanQuota(
  db: DbOrTx,
  workspaceId: string,
  delta: QuotaDelta | undefined,
): Promise<CheckResult> {
  if (!delta) return { ok: true };
  const status = await getQuotaStatus(db, workspaceId);
  return evaluateQuota(status.limits, status.used, delta);
}

// The spend-cap guard of the operations engine.
export async function checkPlanSpendCap(
  db: DbOrTx,
  workspaceId: string,
  plan: { paid: boolean; cost: { monthlyCents: number } },
  now = new Date(),
): Promise<CheckResult> {
  if (!plan.paid) return { ok: true };
  const [accounts, billing, projected] = await Promise.all([
    readAccountBilling([workspaceId]),
    getWorkspaceBilling(db, workspaceId),
    projectedMonth(db, workspaceId, now),
  ]);
  const account = accounts.get(workspaceId);
  return decideSpendCap({
    paid: plan.paid,
    planMonthlyCents: plan.cost.monthlyCents,
    cardStatus: account?.cardStatus ?? "none",
    unpaidStage: unpaidStage(account?.pastDueSince ?? null, now),
    projectedMonthCents: projected.totalCents,
    spendCapCents: billing.spendCapCents,
  });
}

// A workspace owner or admin changes the cap, up to the ceiling the operator set.
export async function setSpendCap(
  db: DbOrTx,
  input: { workspace: WorkspaceRef; spendCapCents: number; actor: AuditActor },
) {
  const billing = await getWorkspaceBilling(db, input.workspace.id);
  if (input.spendCapCents > billing.capCeilingCents) {
    return {
      ok: false as const,
      reason: "above_ceiling" as const,
      capCeilingCents: billing.capCeilingCents,
    };
  }
  const updated = await updateWorkspaceBilling(db, input.workspace.id, {
    spendCapCents: input.spendCapCents,
  });
  await recordEvent(db, {
    workspaceId: input.workspace.id,
    actor: input.actor,
    type: "billing.spend_cap_changed",
    subject: workspaceSubject(input.workspace),
    changes: {
      spendCapCents: { from: billing.spendCapCents, to: updated.spendCapCents },
    },
  });
  return { ok: true as const, billing: updated };
}

// Operators set the ceiling and may set any cap up to it.
export async function setSpendLimits(
  db: DbOrTx,
  input: {
    workspace: WorkspaceRef;
    spendCapCents: number;
    capCeilingCents: number;
    actor: AuditActor;
  },
) {
  if (input.spendCapCents > input.capCeilingCents) {
    return { ok: false as const, reason: "cap_above_ceiling" as const };
  }
  const before = await getWorkspaceBilling(db, input.workspace.id);
  const updated = await updateWorkspaceBilling(db, input.workspace.id, {
    spendCapCents: input.spendCapCents,
    capCeilingCents: input.capCeilingCents,
  });
  await recordEvent(db, {
    workspaceId: input.workspace.id,
    actor: input.actor,
    type: "billing.spend_limits_changed",
    subject: workspaceSubject(input.workspace),
    changes: {
      spendCapCents: { from: before.spendCapCents, to: updated.spendCapCents },
      capCeilingCents: {
        from: before.capCeilingCents,
        to: updated.capCeilingCents,
      },
    },
  });
  return { ok: true as const, billing: updated };
}

export async function setQuotaOverride(
  db: DbOrTx,
  input: {
    workspace: WorkspaceRef;
    override: Omit<QuotaOverrideInput, "workspaceId">;
    actor: AuditActor;
  },
) {
  const before = await getQuotaOverride(db, input.workspace.id);
  const values = { ...input.override, updatedBy: input.actor.id };
  await db
    .insert(WorkspaceQuotaOverride)
    .values({ workspaceId: input.workspace.id, ...values })
    .onConflictDoUpdate({
      target: WorkspaceQuotaOverride.workspaceId,
      set: values,
    });
  const changes = Object.fromEntries(
    Object.entries(input.override).flatMap(([key, to]) => {
      const from = before?.[key as keyof QuotaOverride] ?? null;
      return from === to ? [] : [[key, { from, to }]];
    }),
  );
  await recordEvent(db, {
    workspaceId: input.workspace.id,
    actor: input.actor,
    type: "billing.quota_override_changed",
    subject: workspaceSubject(input.workspace),
    changes,
  });
  return getQuotaStatus(db, input.workspace.id);
}

// Operator view of one workspace's billing.
export async function getOperatorBillingView(
  db: DbOrTx,
  workspaceId: string,
  now = new Date(),
) {
  const [accounts, billing, quotas, projected] = await Promise.all([
    readAccountBilling([workspaceId]),
    getWorkspaceBilling(db, workspaceId),
    getQuotaStatus(db, workspaceId),
    projectedMonth(db, workspaceId, now),
  ]);
  return {
    cardStatus: accounts.get(workspaceId)?.cardStatus ?? "none",
    spendCapCents: billing.spendCapCents,
    capCeilingCents: billing.capCeilingCents,
    unpaidStage: billing.unpaidStage,
    projectedMonthCents: projected.totalCents,
    quotas,
  };
}
