import { createFileRoute } from "@tanstack/react-router";
import { stripeFromEnv } from "~/features/billing/server/stripe-from-env";
import { handleStripeWebhook } from "~/features/billing/server/webhook";
import { pool } from "~/platform/db";
import { env } from "~/platform/env";

export const Route = createFileRoute("/api/billing/stripe")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handleStripeWebhook(request, {
          pool,
          gateway: stripeFromEnv(),
          secret: env.STRIPE_WEBHOOK_SECRET,
        }),
    },
  },
});
