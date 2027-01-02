import { createFileRoute } from "@tanstack/react-router";
import { billingApps } from "~/features/billing/server/billing-apps";
import { handlePurchaseRequest } from "~/features/billing/server/purchase-request";
import { stripeFromEnv } from "~/features/billing/server/stripe-from-env";
import { pool } from "~/platform/db";

export const Route = createFileRoute("/api/billing/purchases")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handlePurchaseRequest(request, {
          pool,
          apps: billingApps,
          gateway: stripeFromEnv(),
        }),
    },
  },
});
