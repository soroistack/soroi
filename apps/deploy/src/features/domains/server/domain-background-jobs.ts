import type { BackgroundJob } from "~/platform/background-jobs";

// Renewals, expiry reminders, nameserver retries and refunds of payments whose plan never ran.
// Hourly, so a restart never skips a day; each step is idempotent per registration and expiry date.
export const domainRenewalJob: BackgroundJob = {
  name: "domains.renewals",
  intervalMs: 60 * 60_000,
  run: async () => {
    const { db } = await import("~/platform/db");
    const { defaultDomainDeps } =
      await import("~/features/domains/server/domain-deps");
    const { runDomainDailyJob } =
      await import("~/features/domains/server/renewals");
    const { settleAbandonedOrders } =
      await import("~/features/domains/server/abandoned-orders");
    await runDomainDailyJob(db, defaultDomainDeps);
    await settleAbandonedOrders(db, defaultDomainDeps);
  },
};

// Transfers take days at the registry. This asks the registrar about each pending one, then
// finishes it (nameservers, registration) or refunds it. Porkbun's webhook may finish it sooner.
export const domainTransferJob: BackgroundJob = {
  name: "domains.transfers",
  intervalMs: 30 * 60_000,
  run: async () => {
    const { db } = await import("~/platform/db");
    const { defaultDomainDeps } =
      await import("~/features/domains/server/domain-deps");
    const { pollTransfers } =
      await import("~/features/domains/server/transfer");
    await pollTransfers(db, defaultDomainDeps);
  },
};

export const registrarBalanceJob: BackgroundJob = {
  name: "domains.registrar-balance",
  intervalMs: 60 * 60_000,
  run: async () => {
    const { db } = await import("~/platform/db");
    const { defaultDomainDeps } =
      await import("~/features/domains/server/domain-deps");
    const { checkRegistrarBalances } =
      await import("~/features/domains/server/balance-monitor");
    await checkRegistrarBalances(db, defaultDomainDeps);
  },
};
