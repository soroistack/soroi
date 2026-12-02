import type { AuditActor } from "~/features/audit/server/service";
import type { DomainContact as ContactValues } from "~/features/domains/domains";
import type {
  DomainDeps,
  Registrars,
} from "~/features/domains/server/domain-deps";
import type { DomainPricing } from "~/features/domains/server/selling-price";
import type { DbOrTx } from "~/platform/db";
import type {
  AvailabilityStatus,
  Money,
  RegistrantContact,
  RegistrarId,
} from "~/providers/registrar/capabilities";
import type { RegistrarCatalogs } from "~/providers/registrar/routing";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { recordEvent } from "~/features/audit/server/service";
import { isReservedDomain, normalizeDomain } from "~/features/dns/dns";
import {
  findOverlappingZone,
  findWorkspaceZone,
} from "~/features/dns/server/service";
import {
  contactProblemsFor,
  domainContactInput,
  isGenericTld,
  searchCandidates,
} from "~/features/domains/domains";
import { requireRegistrar } from "~/features/domains/server/domain-deps";
import {
  DomainContact,
  DomainOrder,
  DomainRegistration,
  DomainSetting,
  DomainSpendCap,
  RegistrarBalance,
} from "~/features/domains/server/schema";
import { sellingCents } from "~/features/domains/server/selling-price";
import { tldOf } from "~/providers/registrar/capabilities";
import { registrarFor } from "~/providers/registrar/routing";

const DAY_MS = 24 * 60 * 60 * 1000;
const CATALOG_TTL_MS = 6 * 60 * 60 * 1000;
const USD_EUR_RATE_KEY = "usd_eur_rate";

// ---- Pricing ----

export async function getUsdEurOverride(db: DbOrTx) {
  const [row] = await db
    .select({ value: DomainSetting.value })
    .from(DomainSetting)
    .where(eq(DomainSetting.key, USD_EUR_RATE_KEY));
  const rate = row ? Number(row.value) : Number.NaN;
  return Number.isFinite(rate) && rate > 0 ? rate : null;
}

// Env markup and the FX rate, with the operator's FX override when set.
export async function loadPricing(
  db: DbOrTx,
  deps: Pick<DomainDeps, "config">,
): Promise<DomainPricing> {
  const [config, override] = await Promise.all([
    deps.config(),
    getUsdEurOverride(db),
  ]);
  return {
    ...config.pricing,
    usdEurRate: override ?? config.pricing.usdEurRate,
  };
}

export async function setUsdEurOverride(
  db: DbOrTx,
  input: { rate: number | null; actor: AuditActor },
) {
  const before = await getUsdEurOverride(db);
  if (input.rate === null) {
    await db
      .delete(DomainSetting)
      .where(eq(DomainSetting.key, USD_EUR_RATE_KEY));
  } else {
    const values = { value: String(input.rate), updatedBy: input.actor.id };
    await db
      .insert(DomainSetting)
      .values({ key: USD_EUR_RATE_KEY, ...values })
      .onConflictDoUpdate({ target: DomainSetting.key, set: values });
  }
  await recordEvent(db, {
    workspaceId: null,
    actor: input.actor,
    type: "domain.settings_changed",
    subject: { type: "domain", id: null, label: "USD to EUR rate" },
    changes: { usdEurRate: { from: before, to: input.rate } },
  });
}

// TLD lists per registrar, for routing. Loaded once every few hours, per process.
const catalogCache = new Map<RegistrarId, { tlds: Set<string>; at: number }>();

export async function loadCatalogs(
  registrars: Registrars,
  now: Date,
): Promise<RegistrarCatalogs> {
  const catalogs: RegistrarCatalogs = {};
  for (const id of ["porkbun", "inwx"] as const) {
    const registrar = registrars[id];
    if (!registrar) {
      catalogs[id] = new Set();
      continue;
    }
    const cached = catalogCache.get(id);
    if (cached && now.getTime() - cached.at < CATALOG_TTL_MS) {
      catalogs[id] = cached.tlds;
      continue;
    }
    try {
      const prices = await registrar.getPrices([]);
      const tlds = new Set(prices.map((price) => price.tld));
      catalogCache.set(id, { tlds, at: now.getTime() });
      catalogs[id] = tlds;
    } catch (error) {
      // Without the list, routing falls back to the static rule.
      console.warn(`Soroi Deploy could not load ${id} prices`, error);
    }
  }
  return catalogs;
}

export function clearCatalogCache() {
  catalogCache.clear();
}

// ---- Contact ----

export async function getDomainContact(db: DbOrTx, workspaceId: string) {
  const [row] = await db
    .select()
    .from(DomainContact)
    .where(eq(DomainContact.workspaceId, workspaceId));
  if (!row) return null;
  return domainContactInput.parse(row);
}

export async function saveDomainContact(
  db: DbOrTx,
  input: {
    workspace: { id: string; name: string };
    contact: ContactValues;
    actor: AuditActor;
  },
) {
  const values = { ...input.contact };
  await db
    .insert(DomainContact)
    .values({ workspaceId: input.workspace.id, ...values })
    .onConflictDoUpdate({ target: DomainContact.workspaceId, set: values });
  // Personal data stays out of the audit log. Only the fact and the country are recorded.
  await recordEvent(db, {
    workspaceId: input.workspace.id,
    actor: input.actor,
    type: "domain.contact_saved",
    subject: {
      type: "workspace",
      id: input.workspace.id,
      label: input.workspace.name,
    },
    details: { kind: values.kind, country: values.country },
  });
  return values;
}

export function toRegistrantContact(contact: ContactValues): RegistrantContact {
  return { ...contact };
}

// The workspace contact, checked against the TLD's rules. Throws a message the person can act on.
export async function requireContactFor(
  db: DbOrTx,
  workspaceId: string,
  tld: string,
) {
  const contact = await getDomainContact(db, workspaceId);
  if (!contact) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message:
        "Add the domain owner's details first (Domains → Find a domain → Buy). Domains are registered in the owner's own name.",
    });
  }
  const problems = Object.values(contactProblemsFor(tld, contact));
  if (problems.length > 0) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: `The owner details do not fit .${tld}: ${problems.join(" ")}`,
    });
  }
  return contact;
}

// ---- Spend cap ----

export async function yearlyCapCents(
  db: DbOrTx,
  workspaceId: string,
  deps: Pick<DomainDeps, "config">,
) {
  const [row] = await db
    .select({ cap: DomainSpendCap.yearlyCapCents })
    .from(DomainSpendCap)
    .where(eq(DomainSpendCap.workspaceId, workspaceId));
  return row?.cap ?? (await deps.config()).yearlyCapCents;
}

const SPENT_STATUSES = [
  "charged",
  "registering",
  "transfer_pending",
  "active",
  "refund_failed",
] as const;

// Domain money of the last 365 days, excl. VAT. Refunded and unpaid orders do not count.
export async function domainSpendCents(
  db: DbOrTx,
  workspaceId: string,
  now: Date,
  exceptOrderKey?: string,
) {
  const since = new Date(now.getTime() - 365 * DAY_MS);
  const [row] = await db
    .select({
      total: sql<number>`coalesce(sum(${DomainOrder.amountCents}), 0)::integer`,
    })
    .from(DomainOrder)
    .where(
      and(
        eq(DomainOrder.workspaceId, workspaceId),
        inArray(DomainOrder.status, [...SPENT_STATUSES]),
        gte(DomainOrder.createdAt, since),
        exceptOrderKey
          ? sql`${DomainOrder.orderKey} <> ${exceptOrderKey}`
          : undefined,
      ),
    );
  return row?.total ?? 0;
}

export async function checkDomainSpendCap(
  db: DbOrTx,
  input: {
    workspaceId: string;
    amountCents: number;
    now: Date;
    exceptOrderKey?: string;
  },
  deps: Pick<DomainDeps, "config">,
) {
  const [cap, spent] = await Promise.all([
    yearlyCapCents(db, input.workspaceId, deps),
    domainSpendCents(db, input.workspaceId, input.now, input.exceptOrderKey),
  ]);
  const total = spent + input.amountCents;
  if (total > cap) {
    const euros = (cents: number) => `€${(cents / 100).toFixed(2)}`;
    return {
      ok: false as const,
      reason: `This would take domain spending over the last 12 months to ${euros(total)}, over the ${euros(cap)} yearly domain limit. Ask support to raise it.`,
    };
  }
  return { ok: true as const, capCents: cap, spentCents: spent };
}

export async function setDomainSpendCap(
  db: DbOrTx,
  input: {
    workspace: { id: string; name: string };
    yearlyCapCents: number | null;
    actor: AuditActor;
  },
  deps: Pick<DomainDeps, "config">,
) {
  const before = await yearlyCapCents(db, input.workspace.id, deps);
  if (input.yearlyCapCents === null) {
    await db
      .delete(DomainSpendCap)
      .where(eq(DomainSpendCap.workspaceId, input.workspace.id));
  } else {
    const values = {
      yearlyCapCents: input.yearlyCapCents,
      updatedBy: input.actor.id,
    };
    await db
      .insert(DomainSpendCap)
      .values({ workspaceId: input.workspace.id, ...values })
      .onConflictDoUpdate({ target: DomainSpendCap.workspaceId, set: values });
  }
  const after = await yearlyCapCents(db, input.workspace.id, deps);
  await recordEvent(db, {
    workspaceId: input.workspace.id,
    actor: input.actor,
    type: "domain.spend_cap_changed",
    subject: {
      type: "workspace",
      id: input.workspace.id,
      label: input.workspace.name,
    },
    changes: { yearlyCapCents: { from: before, to: after } },
  });
  return after;
}

// ---- Search and quotes ----

export interface DomainQuote {
  domain: string;
  tld: string;
  registrar: RegistrarId;
  registrarCost: Money;
  registrarRenewal: Money;
  priceCents: number;
  renewalCents: number;
}

export type SearchStatus = AvailabilityStatus | "not_sold" | "in_dokkr";

export interface SearchResult {
  domain: string;
  tld: string;
  status: SearchStatus;
  priceCents: number | null;
  renewalCents: number | null;
  emailVerification: boolean;
}

// Availability and selling prices across the popular TLDs, grouped per registrar.
// Registrar costs stay on the server.
export async function searchDomains(
  db: DbOrTx,
  workspaceId: string,
  query: string,
  deps: DomainDeps,
): Promise<SearchResult[]> {
  const candidates = searchCandidates(query).filter(
    (domain) => normalizeDomain(domain) === domain && !isReservedDomain(domain),
  );
  const registrars = await deps.registrars();
  const [catalogs, pricing] = await Promise.all([
    loadCatalogs(registrars, deps.now()),
    loadPricing(db, deps),
  ]);
  const groups = new Map<RegistrarId, string[]>();
  const results = new Map<string, SearchResult>();
  for (const domain of candidates) {
    const tld = tldOf(domain);
    const id = registrarFor(tld, catalogs);
    const base = {
      domain,
      tld,
      priceCents: null,
      renewalCents: null,
      emailVerification: isGenericTld(tld),
    };
    if (!id || !registrars[id]) {
      results.set(domain, { ...base, status: "not_sold" });
      continue;
    }
    groups.set(id, [...(groups.get(id) ?? []), domain]);
  }
  await Promise.all(
    [...groups].map(async ([id, domains]) => {
      const registrar = registrars[id];
      if (!registrar) return;
      try {
        const checks = await registrar.checkDomains(domains);
        for (const check of checks) {
          const tld = tldOf(check.domain);
          results.set(check.domain, {
            domain: check.domain,
            tld,
            status: check.status,
            priceCents:
              check.status === "available" && check.registration
                ? sellingCents(check.registration, pricing)
                : null,
            renewalCents:
              check.status === "available" && check.renewal
                ? sellingCents(check.renewal, pricing)
                : null,
            emailVerification: isGenericTld(tld),
          });
        }
      } catch (error) {
        console.warn(`Domain check at ${id} failed`, error);
        for (const domain of domains) {
          const tld = tldOf(domain);
          results.set(domain, {
            domain,
            tld,
            status: "unknown",
            priceCents: null,
            renewalCents: null,
            emailVerification: isGenericTld(tld),
          });
        }
      }
    }),
  );
  // A name another Dokkr workspace hosts cannot be bought here, even if the registry says free.
  // The workspace's own zone for the name is fine: buying reuses it.
  for (const result of results.values()) {
    if (result.status !== "available") continue;
    const hosted = await findOverlappingZone(db, result.domain);
    if (
      hosted &&
      (hosted.workspaceId !== workspaceId || hosted.name !== result.domain)
    ) {
      result.status = "in_dokkr";
      result.priceCents = null;
      result.renewalCents = null;
    }
  }
  return candidates.flatMap((domain) => results.get(domain) ?? []);
}

function refusal(message: string) {
  return new TRPCError({ code: "PRECONDITION_FAILED", message });
}

// A fresh availability check and exact price for one domain. Throws when it cannot be bought.
export async function quoteDomain(
  db: DbOrTx,
  domain: string,
  deps: DomainDeps,
): Promise<DomainQuote> {
  const tld = tldOf(domain);
  const registrars = await deps.registrars();
  const catalogs = await loadCatalogs(registrars, deps.now());
  const id = registrarFor(tld, catalogs);
  if (!id) throw refusal(`Soroi Deploy does not sell .${tld} domains.`);
  const registrar = requireRegistrar(registrars, id);
  const [check] = await registrar.checkDomains([domain]);
  if (!check)
    throw refusal(`The registrar did not answer for ${domain}. Try again.`);
  switch (check.status) {
    case "premium":
      throw refusal(
        `${domain} is a premium name. Soroi Deploy does not sell premium domains.`,
      );
    case "taken":
      throw refusal(`${domain} is already registered.`);
    case "invalid":
      throw refusal(`${domain} cannot be registered.`);
    case "unknown":
      throw refusal(
        `The registry did not answer for ${domain}. Try again in a minute.`,
      );
    case "available":
      break;
  }
  if (!check.registration || !check.renewal) {
    throw refusal(`The registrar has no price for ${domain}.`);
  }
  const pricing = await loadPricing(db, deps);
  return {
    domain,
    tld,
    registrar: id,
    registrarCost: check.registration,
    registrarRenewal: check.renewal,
    priceCents: sellingCents(check.registration, pricing),
    renewalCents: sellingCents(check.renewal, pricing),
  };
}

export interface TransferQuote {
  domain: string;
  tld: string;
  registrar: RegistrarId;
  registrarCost: Money;
  // The transfer price. Registries add one year to the expiry date for it.
  priceCents: number;
  renewalCents: number;
}

// The price to move a registered domain to Dokkr. Throws a message the person can act on when
// Dokkr cannot take it.
export async function quoteTransfer(
  db: DbOrTx,
  workspaceId: string,
  domain: string,
  deps: DomainDeps,
): Promise<TransferQuote> {
  const tld = tldOf(domain);
  if (isReservedDomain(domain)) {
    throw refusal(`${domain} cannot be moved to Soroi Deploy.`);
  }
  const existing = await findRegistrationByName(db, domain);
  if (existing) {
    throw refusal(
      existing.workspaceId === workspaceId
        ? `${domain} is already registered in Soroi Deploy.`
        : `${domain} is already in Soroi Deploy.`,
    );
  }
  const hosted = await findOverlappingZone(db, domain);
  if (
    hosted &&
    (hosted.workspaceId !== workspaceId || hosted.name !== domain)
  ) {
    throw refusal(`${domain} is already in Soroi Deploy.`);
  }
  const registrars = await deps.registrars();
  const catalogs = await loadCatalogs(registrars, deps.now());
  const id = registrarFor(tld, catalogs);
  if (!id) throw refusal(`Soroi Deploy does not take .${tld} domains.`);
  const registrar = requireRegistrar(registrars, id);
  const [check] = await registrar.checkDomains([domain]);
  switch (check?.status) {
    case "taken":
      break;
    case "available":
      throw refusal(
        `${domain} is not registered yet. Buy it with Find a domain instead.`,
      );
    case "premium":
      throw refusal(
        `${domain} is a premium name. Soroi Deploy does not take premium domains.`,
      );
    case "invalid":
      throw refusal(`${domain} is not a domain Soroi Deploy can take.`);
    default:
      throw refusal(
        `The registry did not answer for ${domain}. Try again in a minute.`,
      );
  }
  const [price] = await registrar.getPrices([tld]);
  if (price?.tld !== tld || !price.transfer) {
    throw refusal(`Soroi Deploy cannot transfer .${tld} domains yet.`);
  }
  const pricing = await loadPricing(db, deps);
  return {
    domain,
    tld,
    registrar: id,
    registrarCost: price.transfer,
    priceCents: sellingCents(price.transfer, pricing),
    renewalCents: sellingCents(price.renewal, pricing),
  };
}

// ---- Reads ----

export function orderNotFound() {
  return new TRPCError({ code: "NOT_FOUND", message: "Domain not found." });
}

export async function getOwnedRegistration(
  db: DbOrTx,
  workspaceId: string,
  registrationId: string,
) {
  const [row] = await db
    .select()
    .from(DomainRegistration)
    .where(
      and(
        eq(DomainRegistration.id, registrationId),
        eq(DomainRegistration.workspaceId, workspaceId),
      ),
    );
  if (!row) throw orderNotFound();
  return row;
}

const registrationColumns = {
  id: DomainRegistration.id,
  name: DomainRegistration.name,
  tld: DomainRegistration.tld,
  registrar: DomainRegistration.registrar,
  status: DomainRegistration.status,
  zoneId: DomainRegistration.zoneResourceId,
  expiresAt: DomainRegistration.expiresAt,
  autoRenew: DomainRegistration.autoRenew,
  renewalCents: DomainRegistration.renewalCents,
  nameserversSetAt: DomainRegistration.nameserversSetAt,
  createdAt: DomainRegistration.createdAt,
};

export async function listRegistrations(db: DbOrTx, workspaceId: string) {
  return db
    .select(registrationColumns)
    .from(DomainRegistration)
    .where(eq(DomainRegistration.workspaceId, workspaceId))
    .orderBy(DomainRegistration.name);
}

// The registration of a zone, for the domain page. Null when the domain was not bought in Dokkr.
export async function getRegistrationForZone(
  db: DbOrTx,
  workspaceId: string,
  zoneId: string,
) {
  const [row] = await db
    .select(registrationColumns)
    .from(DomainRegistration)
    .where(
      and(
        eq(DomainRegistration.workspaceId, workspaceId),
        eq(DomainRegistration.zoneResourceId, zoneId),
      ),
    );
  if (!row) return null;
  return {
    ...row,
    emailVerification: isGenericTld(row.tld),
    authCodeAvailable: row.registrar === "inwx",
  };
}

// The workspace's orders, newest first. Registrar costs stay on the server.
export async function listDomainOrders(
  db: DbOrTx,
  workspaceId: string,
  limit = 50,
) {
  return db
    .select({
      id: DomainOrder.id,
      kind: DomainOrder.kind,
      domain: DomainOrder.domain,
      years: DomainOrder.years,
      amountCents: DomainOrder.amountCents,
      status: DomainOrder.status,
      failureReason: DomainOrder.failureReason,
      planId: DomainOrder.planId,
      hostedInvoiceUrl: DomainOrder.hostedInvoiceUrl,
      chargedAt: DomainOrder.chargedAt,
      completedAt: DomainOrder.completedAt,
      createdAt: DomainOrder.createdAt,
    })
    .from(DomainOrder)
    .where(eq(DomainOrder.workspaceId, workspaceId))
    .orderBy(desc(DomainOrder.createdAt))
    .limit(limit);
}

// The order and registration of a plan, for live purchase progress in the buy dialog.
export async function getPurchaseProgress(
  db: DbOrTx,
  workspaceId: string,
  planId: string,
) {
  const [order] = await db
    .select({
      id: DomainOrder.id,
      domain: DomainOrder.domain,
      status: DomainOrder.status,
      failureReason: DomainOrder.failureReason,
      registrationId: DomainOrder.registrationId,
    })
    .from(DomainOrder)
    .where(
      and(
        eq(DomainOrder.workspaceId, workspaceId),
        eq(DomainOrder.planId, planId),
      ),
    )
    .orderBy(desc(DomainOrder.createdAt))
    .limit(1);
  if (!order) return null;
  const registration = order.registrationId
    ? (
        await db
          .select({
            zoneId: DomainRegistration.zoneResourceId,
            nameserversSetAt: DomainRegistration.nameserversSetAt,
            tld: DomainRegistration.tld,
          })
          .from(DomainRegistration)
          .where(eq(DomainRegistration.id, order.registrationId))
      )[0]
    : undefined;
  return {
    ...order,
    zoneId: registration?.zoneId ?? null,
    nameserversSet: Boolean(registration?.nameserversSetAt),
    emailVerification: isGenericTld(tldOf(order.domain)),
  };
}

// Transfers of the workspace that are under way or ended in the last 30 days, for the
// transfer progress view.
export async function listTransfers(
  db: DbOrTx,
  workspaceId: string,
  now: Date,
) {
  const rows = await db
    .select({
      id: DomainOrder.id,
      domain: DomainOrder.domain,
      status: DomainOrder.status,
      amountCents: DomainOrder.amountCents,
      failureReason: DomainOrder.failureReason,
      hostedInvoiceUrl: DomainOrder.hostedInvoiceUrl,
      createdAt: DomainOrder.createdAt,
      completedAt: DomainOrder.completedAt,
    })
    .from(DomainOrder)
    .where(
      and(
        eq(DomainOrder.workspaceId, workspaceId),
        eq(DomainOrder.kind, "transfer"),
        inArray(DomainOrder.status, [
          "charged",
          "registering",
          "transfer_pending",
          "active",
          "transfer_failed_refunded",
          "failed_refunded",
          "refund_failed",
        ]),
        gte(DomainOrder.createdAt, new Date(now.getTime() - 30 * DAY_MS)),
      ),
    )
    .orderBy(desc(DomainOrder.createdAt))
    .limit(20);
  // The zone exists from the start of the transfer, so records can be added before the move.
  const zones = await Promise.all(
    rows.map((row) => findWorkspaceZone(db, workspaceId, row.domain)),
  );
  return rows.map((row, index) => ({
    ...row,
    zoneId: zones[index]?.id ?? null,
  }));
}

// ---- Operators ----

export async function listRegistrarBalances(db: DbOrTx) {
  return db
    .select({
      registrar: RegistrarBalance.registrar,
      balance: RegistrarBalance.balance,
      balanceEurCents: RegistrarBalance.balanceEurCents,
      checkedAt: RegistrarBalance.checkedAt,
      lowSince: RegistrarBalance.lowSince,
    })
    .from(RegistrarBalance)
    .orderBy(RegistrarBalance.registrar);
}

export async function findRegistrationByName(db: DbOrTx, name: string) {
  const [row] = await db
    .select()
    .from(DomainRegistration)
    .where(eq(DomainRegistration.name, name));
  return row ?? null;
}

export async function listRegistrationsForOperators(db: DbOrTx, limit = 200) {
  return db
    .select({
      ...registrationColumns,
      workspaceId: DomainRegistration.workspaceId,
      suspendedAt: DomainRegistration.suspendedAt,
      suspendedReason: DomainRegistration.suspendedReason,
    })
    .from(DomainRegistration)
    .orderBy(desc(DomainRegistration.createdAt))
    .limit(limit);
}
