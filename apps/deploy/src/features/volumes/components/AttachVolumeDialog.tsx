import type { VolumeDetail } from "~/features/volumes/volume-types";
import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link2 } from "lucide-react";
import { toast } from "sonner";
import { useVolumeActions } from "~/features/volumes/use-volume-actions";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Select } from "~/ui/Select";
import { Switch } from "~/ui/Switch";

export function AttachVolumeDialog({ volume }: { volume: VolumeDetail }) {
  const trpc = useTRPC();
  const { data: servers } = useSuspenseQuery(
    trpc.volumes.attachTargets.queryOptions(),
  );
  const local = servers.filter((server) => server.location === volume.location);
  const actions = useVolumeActions();
  const [open, setOpen] = useState(false);
  const [serverId, setServerId] = useState("");
  const [automount, setAutomount] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (serverId === "") {
      setError("Choose a server.");
      return;
    }
    setError(null);
    try {
      const planned = await actions.plan({
        operation: "volume.attach",
        input: { id: volume.id, serverId, automount },
      });
      if (planned.plan.status !== "executed") {
        setError(planned.plan.error ?? "Orbit could not attach the volume.");
        return;
      }
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Attaching failed.",
      );
      return;
    }
    const server = local.find((entry) => entry.id === serverId);
    toast.success(`Volume attached to ${server?.name ?? "the server"}.`);
    setOpen(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setError(null);
        if (next) setServerId(local[0]?.id ?? "");
      }}
      trigger={
        <Button variant="primary" disabled={local.length === 0}>
          <Link2 />
          Attach to server
        </Button>
      }
      title={`Attach "${volume.name}"`}
      description="The server sees the volume as a new disk. Free."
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
          label="Server"
          hint="Only servers in the volume's location can use it."
        >
          <Select
            name="serverId"
            items={local.map((server) => ({
              value: server.id,
              label: server.name,
              detail: server.status,
            }))}
            value={serverId}
            onValueChange={setServerId}
          />
        </Field>
        <Switch
          label="Mount it on the server under /mnt"
          checked={automount}
          onCheckedChange={setAutomount}
        />
        {error ? <Alert>{error}</Alert> : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={actions.planning}>
            Attach volume
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
