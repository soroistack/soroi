import type { BillingCard } from "~/features/billing/billing";
import type { StripeCardForm } from "~/features/billing/stripe-card-form";
import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { cardName } from "~/features/billing/billing";
import { CardForm } from "~/features/billing/components/CardForm";
import { TestCardForm } from "~/features/billing/components/TestCardForm";
import { openCardForm } from "~/features/billing/functions";
import { openStripeCardForm } from "~/features/billing/stripe-card-form";
import { Badge } from "~/ui/Badge";
import { Button } from "~/ui/Button";
import { formatDate } from "~/ui/format-date";
import { FormError } from "~/ui/FormError";
import { SettingRow } from "~/ui/SettingRow";

export function CardRow({
  card,
  pastDueSince,
  takesCards,
}: {
  card: BillingCard;
  pastDueSince: string | null;
  takesCards: boolean;
}) {
  const router = useRouter();
  const [form, setForm] = useState<StripeCardForm | "test" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const name =
    card.brand && card.last4 ? cardName(card.brand, card.last4) : null;

  const saved = async () => {
    setForm(null);
    toast.success("Card saved");
    await router.invalidate();
  };

  const open = async () => {
    setPending(true);
    setError(null);
    try {
      const secrets = await openCardForm();
      setForm(secrets ? await openStripeCardForm(secrets) : "test");
    } catch {
      setError("The card form did not open. Try again.");
    }
    setPending(false);
  };

  return (
    <SettingRow
      label="Card"
      value={
        name ??
        (takesCards
          ? "One card pays for every Soroi app."
          : "Soroi does not take cards yet.")
      }
      action={
        <>
          {pastDueSince ? (
            <Badge tone="danger">Unpaid since {formatDate(pastDueSince)}</Badge>
          ) : card.status === "failed" ? (
            <Badge tone="danger">Declined</Badge>
          ) : null}
          {takesCards && !form ? (
            <Button size="sm" loading={pending} onClick={open}>
              {name ? "Change card" : "Add card"}
            </Button>
          ) : null}
        </>
      }
    >
      {form === "test" ? (
        <TestCardForm onSaved={saved} onCancel={() => setForm(null)} />
      ) : form ? (
        <CardForm form={form} onSaved={saved} onCancel={() => setForm(null)} />
      ) : error ? (
        <FormError message={error} />
      ) : null}
    </SettingRow>
  );
}
