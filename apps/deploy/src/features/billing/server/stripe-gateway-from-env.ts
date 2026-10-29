import type { StripeGateway } from "~/features/billing/server/stripe";
import Stripe from "stripe";
import { createStripeGateway } from "~/features/billing/server/stripe";
import { env } from "~/platform/env";

let cachedGateway: StripeGateway | null = null;

// Null when Stripe is not configured. Created on first use.
export function stripeGatewayFromEnv(): StripeGateway | null {
  if (!env.STRIPE_SECRET_KEY) return null;
  cachedGateway ??= createStripeGateway(new Stripe(env.STRIPE_SECRET_KEY));
  return cachedGateway;
}
