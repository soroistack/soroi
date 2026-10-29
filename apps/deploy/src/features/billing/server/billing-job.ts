import type { BackgroundJob } from "~/platform/background-jobs";
import { runMonthlyInvoicing } from "~/features/billing/server/invoicing";
import { stripeGatewayFromEnv } from "~/features/billing/server/stripe-gateway-from-env";
import { applyUnpaidPolicy } from "~/features/billing/server/unpaid-policy";
import { db } from "~/platform/db";

// Moves unpaid workspaces through the policy stages, then invoices last month once per workspace.
// Without Stripe keys there is nothing to invoice.
export const billingJob: BackgroundJob = {
  name: "billing.cycle",
  intervalMs: 15 * 60 * 1000,
  run: async () => {
    await applyUnpaidPolicy(db);
    const gateway = stripeGatewayFromEnv();
    if (gateway) await runMonthlyInvoicing(db, gateway);
  },
};
