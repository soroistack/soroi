import { useState } from "react";
import { cardName, TEST_CARDS } from "~/features/billing/billing";
import { saveTestCard } from "~/features/billing/functions";
import { Button } from "~/ui/Button";
import { cn } from "~/ui/class-names";
import { FormError } from "~/ui/FormError";
import { inputClasses } from "~/ui/input-classes";

export function TestCardForm({
  onSaved,
  onCancel,
}: {
  onSaved: () => Promise<void>;
  onCancel: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <form
      className="flex max-w-md flex-col gap-4"
      onSubmit={async (event) => {
        event.preventDefault();
        const last4 = String(new FormData(event.currentTarget).get("last4"));
        setPending(true);
        setError(null);
        try {
          await saveTestCard({ data: { last4 } });
          await onSaved();
        } catch {
          setError("The card was not saved. Try again.");
        }
        setPending(false);
      }}
    >
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Test card
        <select name="last4" className={cn(inputClasses, "h-10")} autoFocus>
          {TEST_CARDS.map(({ brand, last4 }) => (
            <option key={last4} value={last4}>
              {cardName(brand, last4)}
            </option>
          ))}
        </select>
      </label>
      <p className="text-fg-muted text-sm">
        Test mode, no real card and no money. With Stripe connected, its form
        for the card number and address opens here.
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
