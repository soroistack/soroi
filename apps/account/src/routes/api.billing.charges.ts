import { createFileRoute } from "@tanstack/react-router";
import { billingApps } from "~/features/billing/server/billing-apps";
import { handleChargeReport } from "~/features/billing/server/charge-report";
import { pool } from "~/platform/db";

export const Route = createFileRoute("/api/billing/charges")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handleChargeReport(request, { pool, apps: billingApps }),
    },
  },
});
