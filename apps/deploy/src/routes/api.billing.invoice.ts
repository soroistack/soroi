import { createFileRoute } from "@tanstack/react-router";
import { handleBillingInvoice } from "~/features/billing/server/account-invoice";
import { chargeGatewayFromEnv } from "~/features/billing/server/charge-gateway-from-env";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

export const Route = createFileRoute("/api/billing/invoice")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handleBillingInvoice(request, {
          db,
          secret: env.DEPLOY_RELAY_SECRET,
          invoices: chargeGatewayFromEnv(),
        }),
    },
  },
});
