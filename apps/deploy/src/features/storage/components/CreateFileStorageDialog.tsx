import type { LocationCode } from "~/features/locations/locations";
import { useState } from "react";
import {
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod/v4";
import { formatCents } from "~/features/billing/format-money";
import { findLocation } from "~/features/locations/locations";
import { resourceNameSchema } from "~/features/networks/networks";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { OptionTile } from "~/features/servers/components/OptionTile";
import {
  fileStorageLocation,
  fileStoragePresets,
} from "~/features/storage/storage-presets";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Spinner } from "~/ui/Spinner";
import { Switch } from "~/ui/Switch";

function freeName(taken: readonly string[]) {
  if (!taken.includes("files")) return "files";
  for (let index = 2; ; index += 1) {
    if (!taken.includes(`files-${index}`)) return `files-${index}`;
  }
}

interface CreateFileStorageDialogProps {
  onCreated: (storageBoxId: string) => void;
}

export function CreateFileStorageDialog({
  onCreated,
}: CreateFileStorageDialogProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: boxes } = useSuspenseQuery(
    trpc.storageBoxes.list.queryOptions(),
  );
  const { data: servers } = useSuspenseQuery(
    trpc.volumes.attachTargets.queryOptions(),
  );
  const [open, setOpen] = useState(false);
  // Null until the person types or picks.
  const [typedName, setTypedName] = useState<string | null>(null);
  const [terabytes, setTerabytes] = useState(1);
  const [external, setExternal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const types = useQuery({
    ...trpc.storageBoxes.types.queryOptions(),
    enabled: open,
  });
  const presets = fileStoragePresets(types.data ?? []);
  const location = fileStorageLocation(
    presets,
    servers.map((server) => server.location),
  );
  const name = typedName ?? freeName(boxes.map((box) => box.name));
  const chosen =
    presets.find((preset) => preset.terabytes === terabytes) ?? presets[0];
  const change = usePlannedChange(trpc.storageBoxes, {
    onExecuted: async ({ result }) => {
      setOpen(false);
      await queryClient.invalidateQueries({
        queryKey: trpc.storageBoxes.list.queryKey(),
      });
      toast.success("File storage created. Save its password now.");
      const created = z.object({ id: z.string() }).safeParse(result);
      if (created.success) onCreated(created.data.id);
    },
  });

  async function submit() {
    const parsed = resourceNameSchema.safeParse(name);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a name.");
      return;
    }
    if (!chosen || !location) return;
    setError(null);
    await change.start({
      operation: "storage_box.create",
      input: {
        name: parsed.data,
        type: chosen.type.name,
        location: location as LocationCode,
        access: {
          ssh: true,
          samba: false,
          webdav: false,
          zfs: false,
          reachableExternally: external,
        },
      },
    });
  }

  return (
    <>
      <Dialog
        open={open && !change.planned}
        onOpenChange={(next) => {
          setOpen(next);
          if (next) {
            setTypedName(null);
            setError(null);
          }
        }}
        trigger={
          <Button variant="primary">
            <Plus />
            Add file storage
          </Button>
        }
        title="Add file storage"
        description="A big, cheap space for backups and files. Orbit shows the password once."
      >
        {types.isPending ? (
          <p className="text-fg-muted flex items-center gap-2 text-sm">
            <Spinner /> Loading sizes and prices
          </p>
        ) : presets.length === 0 || !location ? (
          <Alert tone="info">
            File storage is not available right now. Try again later.
          </Alert>
        ) : (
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
                value={name}
                onChange={(event) => setTypedName(event.target.value)}
              />
            </Field>
            <div
              role="radiogroup"
              aria-label="Size"
              className="grid gap-2 sm:grid-cols-3"
            >
              {presets.map((preset) => {
                const price = preset.type.prices.find(
                  (entry) => entry.location === location,
                );
                return (
                  <OptionTile
                    key={preset.terabytes}
                    selected={chosen?.terabytes === preset.terabytes}
                    onSelect={() => setTerabytes(preset.terabytes)}
                  >
                    <span className="text-fg text-sm font-medium">
                      {preset.terabytes} TB
                    </span>
                    <span className="text-fg font-mono text-sm tabular-nums">
                      {price ? `${formatCents(price.monthlyCents)}/mo` : "—"}
                    </span>
                  </OptionTile>
                );
              })}
            </div>
            <p className="text-fg-muted text-[0.8125rem]">
              In {findLocation(location)?.city ?? location}. You can change the
              size later.
            </p>
            <Switch
              label="Allow access from outside the cloud, e.g. your laptop"
              checked={external}
              onCheckedChange={setExternal}
            />
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={change.planning}>
                Review file storage
              </Button>
            </div>
          </form>
        )}
      </Dialog>
      <PlanConfirmDialog change={change} confirmLabel="Create file storage" />
    </>
  );
}
