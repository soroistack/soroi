import { createFileRoute } from "@tanstack/react-router";
import { stripeGatewayFromEnv } from "~/features/billing/server/stripe-gateway-from-env";
import { handleStripeWebhook } from "~/features/billing/server/webhook";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

// Stripe signs the raw body, so the body is read as text before any parsing.
export const Route = createFileRoute("/api/stripe/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const result = await handleStripeWebhook(
          db,
          {
            rawBody: await request.text(),
            signature: request.headers.get("stripe-signature"),
          },
          {
            secret: env.STRIPE_WEBHOOK_SECRET,
            gateway: stripeGatewayFromEnv(),
          },
        );
        return result.status === 200
          ? Response.json({ received: true })
          : Response.json({ error: result.error }, { status: result.status });
      },
    },
  },
});
