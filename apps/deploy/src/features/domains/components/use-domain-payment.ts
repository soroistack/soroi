import type { Stripe } from "@stripe/stripe-js";
import type { Plan } from "~/features/operations/operations";
import { loadStripe } from "@stripe/stripe-js/pure";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { planNeedsPayment } from "~/features/domains/domains";
import { useTRPC } from "~/platform/trpc-client";

// Loads Stripe.js only when a bank asks for 3-D Secure.
let stripePromise: Promise<Stripe | null> | null = null;

// Authorizes the card for a plan's domain payment while the person is here. When the bank asks
// for 3-D Secure, Stripe.js shows the bank's check, then Orbit checks the payment again.
// Pass the result as usePlannedChange's beforeConfirm.
export function useDomainPayment() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const authorize = useMutation(
    trpc.domains.authorizePayment.mutationOptions(),
  );

  return async function pay(plan: Plan) {
    if (!planNeedsPayment(plan)) return;
    for (let round = 0; round < 3; round += 1) {
      const answer = await authorize.mutateAsync({ planId: plan.id });
      if (answer.status === "ready") return;
      const billing = await queryClient.fetchQuery(
        trpc.billing.overview.queryOptions(),
      );
      if (!billing.stripePublishableKey) {
        throw new Error("Card payments are not set up on this Orbit server.");
      }
      stripePromise ??= loadStripe(billing.stripePublishableKey);
      const stripe = await stripePromise;
      if (!stripe) throw new Error("Stripe did not load. Try again.");
      const confirmed = await stripe.handleNextAction({
        clientSecret: answer.clientSecret,
      });
      if (confirmed.error) {
        throw new Error(
          confirmed.error.message ?? "Your bank did not confirm the payment.",
        );
      }
    }
    throw new Error("Your bank asked to confirm again. Try once more.");
  };
}
