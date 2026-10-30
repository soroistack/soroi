import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpDown } from "lucide-react";
import { formatCents } from "~/features/billing/format-money";
import { formatBytes } from "~/features/storage-boxes/storage-boxes";
import { prefetchOnIntent } from "~/platform/prefetch-on-intent";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Select } from "~/ui/Select";

interface ChangeStorageBoxTypeDialogProps {
  current: string;
  location: string;
  usedBytes: number;
  onChange: (type: string) => Promise<boolean>;
}

export function ChangeStorageBoxTypeDialog({
  current,
  location,
  usedBytes,
  onChange,
}: ChangeStorageBoxTypeDialogProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState("");
  // client-query: dialog data. The trigger prefetches it on intent, so the dialog opens
  // filled. It loads here only when the click comes first.
  const types = useQuery({
    ...trpc.storageBoxes.types.queryOptions(),
    enabled: open,
  });
  const options = (types.data ?? []).filter(
    (entry) => entry.name !== current && !entry.deprecated,
  );

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button
          variant="secondary"
          {...prefetchOnIntent(
            () =>
              void queryClient.prefetchQuery(
                trpc.storageBoxes.types.queryOptions(),
              ),
          )}
        >
          <ArrowUpDown />
          Change size
        </Button>
      }
      title="Change size"
      description="Files stay. A smaller size needs the used space to fit. Billing changes to the new price, excl. VAT."
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!type) return;
          setOpen(false);
          void onChange(type);
        }}
      >
        <Field label="New size">
          <Select
            placeholder="Pick a size"
            items={options.map((entry) => {
              const price = entry.prices.find(
                (item) => item.location === location,
              );
              return {
                value: entry.name,
                label: `${entry.name.toUpperCase()} · ${formatBytes(entry.sizeBytes)}`,
                detail: price
                  ? `${formatCents(price.monthlyCents)}/mo`
                  : "not sold here",
                disabled: !price || entry.sizeBytes < usedBytes,
              };
            })}
            value={type || null}
            onValueChange={setType}
          />
        </Field>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={!type}>
            Review price
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
