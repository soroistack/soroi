import type { StripeCardForm } from "~/features/billing/stripe-card-form";
import { useCallback, useState } from "react";
import { finishCardForm } from "~/features/billing/functions";
import { Button } from "~/ui/Button";
import { FormError } from "~/ui/FormError";

export function CardForm({
  form,
  onSaved,
  onCancel,
}: {
  form: StripeCardForm;
  onSaved: () => Promise<void>;
  onCancel: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  const payment = useCallback(
    (node: HTMLDivElement) => {
      form.payment.mount(node);
      return () => form.payment.unmount();
    },
    [form],
  );
  const address = useCallback(
    (node: HTMLDivElement) => {
      form.address.mount(node);
      return () => form.address.unmount();
    },
    [form],
  );

  const save = async () => {
    if (!confirmed) {
      const result = await form.confirm();
      if (result.error) {
        return result.error.message ?? "The card was not accepted.";
      }
      setConfirmed(true);
    }
    const { saved } = await finishCardForm();
    if (!saved) return "Stripe does not show the card yet. Try again.";
    await onSaved();
    return null;
  };

  return (
    <form
      className="flex max-w-md flex-col gap-4"
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setError(
          await save().catch(() => "The card was not saved. Try again."),
        );
        setPending(false);
      }}
    >
      <div ref={payment} />
      <div ref={address} />
      <p className="text-fg-muted text-sm">
        The address goes on your invoices. Stripe keeps the card number, Soroi
        never sees it.
      </p>
      <FormError message={error} />
      <div className="flex gap-2">
        <Button type="submit" variant="primary" size="sm" loading={pending}>
          Save card
        </Button>
        <Button variant="ghost" size="sm" disabled={pending} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
