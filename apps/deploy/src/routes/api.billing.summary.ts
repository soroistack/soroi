import { createFileRoute } from "@tanstack/react-router";
import { handleBillingSummary } from "~/features/billing/server/account-summary";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

export const Route = createFileRoute("/api/billing/summary")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handleBillingSummary(request, { db, secret: env.DEPLOY_RELAY_SECRET }),
    },
  },
});
