import type { Stripe } from "@stripe/stripe-js";
import { useState } from "react";
import { Elements } from "@stripe/react-stripe-js";
import { loadStripe } from "@stripe/stripe-js/pure";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { CardSetupForm } from "~/features/billing/components/CardSetupForm";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Spinner } from "~/ui/Spinner";

// Loads Stripe.js only when someone adds a card.
let stripePromise: Promise<Stripe | null> | null = null;

export function AddCardDialog({ replace }: { replace: boolean }) {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.billing.overview.queryOptions());
  const [open, setOpen] = useState(false);
  const setup = useMutation(trpc.billing.startCardSetup.mutationOptions());

  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next) {
      setup.reset();
      return;
    }
    stripePromise ??= loadStripe(data.stripePublishableKey);
    setup.mutate();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={changeOpen}
      trigger={
        <Button
          variant={replace ? "secondary" : "primary"}
          className="self-start"
        >
          {replace ? "Replace card" : "Add card"}
        </Button>
      }
      title={replace ? "Replace card" : "Add a card"}
      description="Stripe stores the card. Orbit never sees the number."
    >
      {setup.error ? (
        <Alert>{setup.error.message}</Alert>
      ) : setup.data && stripePromise ? (
        <Elements
          stripe={stripePromise}
          options={{
            clientSecret: setup.data.clientSecret,
            appearance: { theme: "night", variables: { borderRadius: "10px" } },
          }}
        >
          <CardSetupForm onDone={() => changeOpen(false)} />
        </Elements>
      ) : (
        <div className="text-fg-muted flex items-center gap-2 py-6 text-sm">
          <Spinner /> Connecting to Stripe…
        </div>
      )}
    </Dialog>
  );
}
