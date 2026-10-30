import type { LocationCode } from "~/features/locations/locations";
import type { AccessKey } from "~/features/storage-boxes/storage-boxes";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { formatCents } from "~/features/billing/format-money";
import { LOCATIONS } from "~/features/locations/locations";
import { resourceNameSchema } from "~/features/networks/networks";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import {
  ACCESS_KEYS,
  ACCESS_LABELS,
  formatBytes,
} from "~/features/storage-boxes/storage-boxes";
import { prefetchOnIntent } from "~/platform/prefetch-on-intent";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Select } from "~/ui/Select";
import { Switch } from "~/ui/Switch";

const DEFAULT_ACCESS: Record<AccessKey, boolean> = {
  ssh: true,
  samba: false,
  webdav: false,
  zfs: false,
  reachableExternally: false,
};

export function CreateStorageBoxDialog() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState("bx11");
  const [location, setLocation] = useState<LocationCode>("fsn1");
  const [access, setAccess] = useState(DEFAULT_ACCESS);
  const [error, setError] = useState<string | null>(null);
  // client-query: dialog data. The trigger prefetches it on intent, so the dialog opens
  // filled. It loads here only when the click comes first.
  const types = useQuery({
    ...trpc.storageBoxes.types.queryOptions(),
    enabled: open,
  });
  const change = usePlannedChange(trpc.storageBoxes, {
    onExecuted: async ({ result }) => {
      await queryClient.invalidateQueries({
        queryKey: trpc.storageBoxes.list.queryKey(),
      });
      const created = result as { id: string; name: string } | null;
      toast.success(
        `Storage box "${created?.name ?? ""}" created. Save its password now.`,
      );
      setOpen(false);
      if (created) {
        await navigate({
          to: "/storage-boxes/$storageBoxId",
          params: { storageBoxId: created.id },
        });
      }
    },
  });

  const available = types.data ?? [];
  const locations = LOCATIONS.filter((entry) =>
    available.some((item) =>
      item.prices.some((price) => price.location === entry.code),
    ),
  );

  async function submit() {
    const parsed = resourceNameSchema.safeParse(name);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a name.");
      return;
    }
    setError(null);
    await change.start({
      operation: "storage_box.create",
      input: { name: parsed.data, type, location, access },
    });
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (next) {
            setName("");
            setAccess(DEFAULT_ACCESS);
            setError(null);
          }
        }}
        trigger={
          <Button
            variant="primary"
            {...prefetchOnIntent(
              () =>
                void queryClient.prefetchQuery(
                  trpc.storageBoxes.types.queryOptions(),
                ),
            )}
          >
            <Plus />
            Create storage box
          </Button>
        }
        title="Create storage box"
        description="Orbit generates the password and shows it to you once. Billed monthly, excl. VAT."
      >
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <Field label="Name" error={error}>
            <Input
              autoComplete="off"
              placeholder="backups"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Field label="Location">
            <Select
              items={(locations.length > 0 ? locations : LOCATIONS).map(
                (entry) => ({
                  value: entry.code,
                  label: `${entry.city} (${entry.code})`,
                }),
              )}
              value={location}
              onValueChange={setLocation}
            />
          </Field>
          <Field label="Size">
            <Select
              items={available
                .filter((entry) => !entry.deprecated)
                .map((entry) => {
                  const price = entry.prices.find(
                    (item) => item.location === location,
                  );
                  return {
                    value: entry.name,
                    label: `${entry.name.toUpperCase()} · ${formatBytes(entry.sizeBytes)}`,
                    detail: price
                      ? `${formatCents(price.monthlyCents)}/mo`
                      : "not sold here",
                    disabled: !price,
                  };
                })}
              value={type}
              onValueChange={setType}
            />
          </Field>
          <fieldset className="flex flex-col gap-2">
            <legend className="text-fg mb-1 text-sm font-medium">Access</legend>
            {ACCESS_KEYS.map((key) => (
              <Switch
                key={key}
                label={ACCESS_LABELS[key]}
                checked={access[key]}
                onCheckedChange={(checked) =>
                  setAccess({ ...access, [key]: checked })
                }
              />
            ))}
          </fieldset>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={change.planning}>
              Review price
            </Button>
          </div>
        </form>
      </Dialog>
      <PlanConfirmDialog change={change} confirmLabel="Create storage box" />
    </>
  );
}
