import { createFileRoute } from "@tanstack/react-router";
import { handleBillingUsage } from "~/features/billing/server/account-usage";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

export const Route = createFileRoute("/api/billing/usage")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handleBillingUsage(request, { db, secret: env.DEPLOY_RELAY_SECRET }),
    },
  },
});
