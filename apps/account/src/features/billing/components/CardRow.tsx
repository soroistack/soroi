import type { BillingCard } from "~/features/billing/billing";
import type { StripeCardForm } from "~/features/billing/stripe-card-form";
import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { CardForm } from "~/features/billing/components/CardForm";
import { openCardForm } from "~/features/billing/functions";
import { openStripeCardForm } from "~/features/billing/stripe-card-form";
import { Badge } from "~/ui/Badge";
import { Button } from "~/ui/Button";
import { formatDate } from "~/ui/format-date";
import { FormError } from "~/ui/FormError";
import { SettingRow } from "~/ui/SettingRow";

function cardName({ brand, last4 }: BillingCard) {
  if (!brand || !last4) return null;
  return `${brand.charAt(0).toUpperCase()}${brand.slice(1)} ending in ${last4}`;
}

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
  const [form, setForm] = useState<StripeCardForm | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const name = cardName(card);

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
      if (secrets) setForm(await openStripeCardForm(secrets));
      else await saved();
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
      {form ? (
        <CardForm form={form} onSaved={saved} onCancel={() => setForm(null)} />
      ) : error ? (
        <FormError message={error} />
      ) : null}
    </SettingRow>
  );
}
