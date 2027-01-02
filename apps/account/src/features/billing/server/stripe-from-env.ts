import type { StripeGateway } from "~/features/billing/server/stripe";
import Stripe from "stripe";
import { createFakeStripe } from "~/features/billing/server/fake-stripe";
import { createStripeGateway } from "~/features/billing/server/stripe";
import { env } from "~/platform/env";

let gateway: StripeGateway | null = null;

export function stripeFromEnv() {
  if (env.STRIPE_SECRET_KEY) {
    gateway ??= createStripeGateway(new Stripe(env.STRIPE_SECRET_KEY));
  } else if (env.APP_ENV === "development") {
    gateway ??= createFakeStripe().gateway;
  }
  return gateway;
}
