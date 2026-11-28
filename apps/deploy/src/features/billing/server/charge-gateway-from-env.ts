import type { FakeChargeGateway } from "~/features/billing/server/fake-charges";
import type { ChargeGateway } from "~/features/billing/server/stripe";
import { testCardAllowed } from "~/features/billing/server/cards";
import { createFakeChargeGateway } from "~/features/billing/server/fake-charges";
import { stripeGatewayFromEnv } from "~/features/billing/server/stripe-gateway-from-env";

const store = globalThis as { dokkrDevCharges?: FakeChargeGateway };

// Stripe when configured. With the development test card, an in-memory fake that always pays.
// Null otherwise: Dokkr then cannot take one-off payments.
export function chargeGatewayFromEnv(): ChargeGateway | null {
  const stripe = stripeGatewayFromEnv();
  if (stripe) return stripe;
  if (!testCardAllowed()) return null;
  store.dokkrDevCharges ??= createFakeChargeGateway();
  return store.dokkrDevCharges.gateway;
}
