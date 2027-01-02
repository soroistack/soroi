import { definePlugin } from "nitro";

import { runMonthlyInvoices } from "../src/features/billing/server/monthly-invoices";
import { stripeFromEnv } from "../src/features/billing/server/stripe-from-env";
import { pool } from "../src/platform/db";

const TICK_MS = 15 * 60_000;

export default definePlugin(() => {
  const gateway = stripeFromEnv();
  if (!gateway) return;
  setInterval(async () => {
    try {
      await runMonthlyInvoices(pool, gateway);
    } catch (error) {
      console.error("Monthly invoices could not run", error);
    }
  }, TICK_MS).unref();
});
