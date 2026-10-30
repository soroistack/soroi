import type { LocationCode } from "~/features/locations/locations";
import { useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod/v4";
import { LOCATIONS } from "~/features/locations/locations";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { diskNameFor } from "~/features/storage/storage-presets";
import { VolumePrice } from "~/features/volumes/components/VolumePrice";
import {
  MAX_VOLUME_GB,
  MIN_VOLUME_GB,
  volumeSizeSchema,
} from "~/features/volumes/volumes";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Select } from "~/ui/Select";

const NO_SERVER = "";

interface CreateDiskDialogProps {
  // Runs with the new disk's ID, e.g. to show its mount instructions.
  onCreated: (volumeId: string, title: string) => void;
}

export function CreateDiskDialog({ onCreated }: CreateDiskDialogProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: servers } = useSuspenseQuery(
    trpc.volumes.attachTargets.queryOptions(),
  );
  const { data: volumes } = useSuspenseQuery(trpc.volumes.list.queryOptions());
  const [open, setOpen] = useState(false);
  const [serverId, setServerId] = useState(servers[0]?.id ?? NO_SERVER);
  const [location, setLocation] = useState<LocationCode>("fsn1");
  const [sizeGb, setSizeGb] = useState(50);
  const [error, setError] = useState<string | null>(null);
  const server = servers.find((entry) => entry.id === serverId) ?? null;
  const diskLocation = (server?.location ?? location) as LocationCode;
  const title = server ? `Disk for ${server.name}` : "Extra disk";
  const change = usePlannedChange(trpc.volumes, {
    onExecuted: async ({ result }) => {
      setOpen(false);
      await queryClient.invalidateQueries({ queryKey: trpc.volumes.pathKey() });
      toast.success(`${title} created.`);
      const created = z.object({ id: z.string() }).safeParse(result);
      if (created.success) onCreated(created.data.id, title);
    },
  });

  async function submit() {
    const size = volumeSizeSchema.safeParse(sizeGb);
    if (!size.success) {
      setError(size.error.issues[0]?.message ?? "Enter a size.");
      return;
    }
    setError(null);
    await change.start({
      operation: "volume.create",
      input: {
        name: diskNameFor(
          server?.name ?? null,
          volumes.map((volume) => volume.name),
        ),
        sizeGb: size.data,
        location: diskLocation,
        format: "ext4",
        serverId: server?.id,
        automount: true,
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
            setServerId(servers[0]?.id ?? NO_SERVER);
            setError(null);
          }
        }}
        trigger={
          <Button variant="primary">
            <Plus />
            Add disk
          </Button>
        }
        title="Add an extra disk"
        description="More space for a server. The data stays when you rebuild or delete the server."
      >
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <Field
            label="For server"
            hint={
              servers.length === 0
                ? "You have no servers yet. The disk waits until you attach it."
                : "The disk is ready to use on this server."
            }
          >
            <Select
              items={[
                ...servers.map((entry) => ({
                  value: entry.id,
                  label: entry.name,
                  detail: entry.location,
                })),
                { value: NO_SERVER, label: "No server yet" },
              ]}
              value={serverId}
              onValueChange={setServerId}
            />
          </Field>
          {server ? null : (
            <Field label="Location">
              <Select
                items={LOCATIONS.map((entry) => ({
                  value: entry.code,
                  label: entry.city,
                  detail: entry.code,
                }))}
                value={location}
                onValueChange={setLocation}
              />
            </Field>
          )}
          <Field
            label="Size in GB"
            hint={`${MIN_VOLUME_GB} to ${MAX_VOLUME_GB} GB. You can grow it later.`}
            error={error}
          >
            <Input
              type="number"
              inputMode="numeric"
              mono
              min={MIN_VOLUME_GB}
              max={MAX_VOLUME_GB}
              step={10}
              value={Number.isNaN(sizeGb) ? "" : sizeGb}
              onChange={(event) => setSizeGb(event.target.valueAsNumber)}
            />
          </Field>
          <VolumePrice sizeGb={sizeGb} location={diskLocation} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={change.planning}>
              Review disk
            </Button>
          </div>
        </form>
      </Dialog>
      <PlanConfirmDialog change={change} confirmLabel="Create disk" />
    </>
  );
}
