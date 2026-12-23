import { createFileRoute } from "@tanstack/react-router";
import { handleChargeReport } from "~/features/billing/server/charge-report";
import { pool } from "~/platform/db";
import { env } from "~/platform/env";

// Only Deploy may report charges, with the secret that only Account and Deploy hold. Another app that
// starts to cost money gets its own secret here. AUTH_SECRET does not work: every app holds it.
const reporters = env.DEPLOY_RELAY_SECRET
  ? [{ app: "deploy" as const, secret: env.DEPLOY_RELAY_SECRET }]
  : [];

export const Route = createFileRoute("/api/billing/charges")({
  server: {
    handlers: {
      POST: ({ request }) => handleChargeReport(request, { pool, reporters }),
    },
  },
});
