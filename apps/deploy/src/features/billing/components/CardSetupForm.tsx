import { useState } from "react";
import {
  PaymentElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";

export function CardSetupForm({ onDone }: { onDone: () => void }) {
  const stripe = useStripe();
  const elements = useElements();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const refresh = useMutation(trpc.billing.refreshCard.mutationOptions());
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!stripe || !elements) return;
    setSaving(true);
    setError(null);
    try {
      const result = await stripe.confirmSetup({
        elements,
        redirect: "if_required",
        confirmParams: { return_url: window.location.href },
      });
      if (result.error) {
        setError(result.error.message ?? "Stripe could not save the card.");
        return;
      }
      // The webhook also stores the card. This call makes the page current at once.
      await refresh.mutateAsync();
      await queryClient.invalidateQueries({
        queryKey: trpc.billing.overview.queryKey(),
      });
      toast.success("Card saved.");
      onDone();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <PaymentElement />
      {error ? <Alert>{error}</Alert> : null}
      <Button
        type="submit"
        variant="primary"
        loading={saving}
        disabled={!stripe || !elements}
      >
        Save card
      </Button>
    </form>
  );
}
