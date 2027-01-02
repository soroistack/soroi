import type { BackgroundJob } from "~/platform/background-jobs";
import { reportCharge } from "~/features/billing/server/account-client";
import { reportFinishedMonths } from "~/features/billing/server/monthly-report";
import { applyUnpaidPolicy } from "~/features/billing/server/unpaid-policy";
import { db } from "~/platform/db";

export const billingJob: BackgroundJob = {
  name: "billing.cycle",
  intervalMs: 15 * 60 * 1000,
  run: async () => {
    await applyUnpaidPolicy(db);
    await reportFinishedMonths(db, reportCharge);
  },
};
