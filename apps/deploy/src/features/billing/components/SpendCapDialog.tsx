import { useState } from "react";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { formatCents } from "~/features/billing/format-money";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { ConfirmDialog } from "~/ui/ConfirmDialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

const EUROS = /^\d+(?:[.,]\d{1,2})?$/;

function toCents(value: string) {
  const trimmed = value.trim();
  if (!EUROS.test(trimmed)) return null;
  const [whole = "0", fraction = ""] = trimmed.replace(",", ".").split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

export function SpendCapDialog() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(trpc.billing.overview.queryOptions());
  const setCap = useMutation(trpc.billing.setSpendCap.mutationOptions());
  const [value, setValue] = useState((data.spendCapCents / 100).toFixed(2));
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const cents = toCents(value);
    if (cents === null) {
      setError("Enter an amount in euros, e.g. 120 or 120.50.");
      throw new Error("Invalid amount.");
    }
    if (cents > data.capCeilingCents) {
      setError(
        `The cap can be at most ${formatCents(data.capCeilingCents)}. Ask support for a higher limit.`,
      );
      throw new Error("Above the ceiling.");
    }
    try {
      await setCap.mutateAsync({ spendCapCents: cents });
    } catch (mutationError) {
      toast.error(
        mutationError instanceof Error ? mutationError.message : "Try again.",
      );
      throw mutationError;
    }
    await queryClient.invalidateQueries({
      queryKey: trpc.billing.overview.queryKey(),
    });
    toast.success(`Spend cap set to ${formatCents(cents)}.`);
  }

  return (
    <ConfirmDialog
      trigger={<Button size="sm">Change cap</Button>}
      title="Change the monthly spend cap"
      description="New paid resources are blocked when the projected month would pass the cap."
      confirmLabel="Save cap"
      onOpenChange={(open) => {
        if (open) {
          setValue((data.spendCapCents / 100).toFixed(2));
          setError(null);
        }
      }}
      onConfirm={save}
    >
      <Field
        label="Monthly cap in euros, excl. VAT"
        hint={`Up to ${formatCents(data.capCeilingCents)}. Ask support for more.`}
        error={error}
      >
        <Input
          mono
          inputMode="decimal"
          value={value}
          onChange={(event) => {
            setValue(event.currentTarget.value);
            setError(null);
          }}
        />
      </Field>
    </ConfirmDialog>
  );
}
