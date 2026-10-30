import type { BackgroundJob } from "~/platform/background-jobs";

// Renewals, expiry reminders and nameserver retries. Hourly, so a restart never skips a day;
// each step is idempotent per registration and expiry date.
export const domainRenewalJob: BackgroundJob = {
  name: "domains.renewals",
  intervalMs: 60 * 60_000,
  run: async () => {
    const { db } = await import("~/platform/db");
    const { defaultDomainDeps } =
      await import("~/features/domains/server/domain-deps");
    const { runDomainDailyJob } =
      await import("~/features/domains/server/renewals");
    await runDomainDailyJob(db, defaultDomainDeps);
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
