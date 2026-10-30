import type { LoadBalancerTypeName } from "~/features/load-balancers/load-balancers";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpDown } from "lucide-react";
import { formatCents } from "~/features/billing/format-money";
import { LOAD_BALANCER_TYPES } from "~/features/load-balancers/load-balancers";
import { prefetchOnIntent } from "~/platform/prefetch-on-intent";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Select } from "~/ui/Select";

interface ChangeTypeDialogProps {
  current: string;
  location: string;
  onChange: (type: LoadBalancerTypeName) => Promise<boolean>;
}

export function ChangeTypeDialog({
  current,
  location,
  onChange,
}: ChangeTypeDialogProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<LoadBalancerTypeName>("lb11");
  // client-query: dialog data. The trigger prefetches it on intent, so the dialog opens
  // filled. It loads here only when the click comes first.
  const prices = useQuery({
    ...trpc.loadBalancers.prices.queryOptions(),
    enabled: open,
  });
  const options = LOAD_BALANCER_TYPES.filter((entry) => entry.name !== current);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setType(options[0]?.name ?? "lb11");
      }}
      trigger={
        <Button
          variant="secondary"
          {...prefetchOnIntent(
            () =>
              void queryClient.prefetchQuery(
                trpc.loadBalancers.prices.queryOptions(),
              ),
          )}
        >
          <ArrowUpDown />
          Change type
        </Button>
      }
      title="Change type"
      description="Billing changes to the new type's monthly price. Excl. VAT."
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          setOpen(false);
          void onChange(type);
        }}
      >
        <Field label="New type">
          <Select
            items={options.map((entry) => {
              const cents =
                prices.data
                  ?.find((item) => item.name === entry.name)
                  ?.prices.find((price) => price.location === location)
                  ?.monthlyCents ?? null;
              return {
                value: entry.name,
                label: `${entry.label} · ${entry.services} services, ${entry.targets} targets`,
                detail: cents === null ? undefined : `${formatCents(cents)}/mo`,
              };
            })}
            value={type}
            onValueChange={setType}
          />
        </Field>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            Review price
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
