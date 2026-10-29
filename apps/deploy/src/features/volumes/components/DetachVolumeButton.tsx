import type { VolumeDetail } from "~/features/volumes/volume-types";
import { Unlink } from "lucide-react";
import { toast } from "sonner";
import { useVolumeActions } from "~/features/volumes/use-volume-actions";
import { Button } from "~/ui/Button";
import { ConfirmDialog } from "~/ui/ConfirmDialog";

// Detach is free and runs as soon as it is planned, so this dialog warns before planning.
export function DetachVolumeButton({ volume }: { volume: VolumeDetail }) {
  const actions = useVolumeActions();
  const serverName = volume.server?.name ?? "the server";

  async function detach() {
    try {
      const planned = await actions.plan({
        operation: "volume.detach",
        input: { id: volume.id },
      });
      if (planned.plan.status !== "executed") {
        throw new Error(planned.plan.error ?? "Detaching failed.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Detaching failed.");
      throw error;
    }
    toast.success(`Volume detached from ${serverName}.`);
  }

  return (
    <ConfirmDialog
      trigger={
        <Button variant="secondary">
          <Unlink />
          Detach
        </Button>
      }
      title={`Detach "${volume.name}" from ${serverName}?`}
      confirmLabel="Detach volume"
      onConfirm={detach}
    >
      <ul className="text-fg flex list-disc flex-col gap-1.5 pl-5 text-sm">
        <li>
          {serverName} loses access to{" "}
          <span className="font-mono">{volume.linuxDevice}</span> at once.
        </li>
        <li>
          Unmount it on the server first, or data not yet written is lost:{" "}
          <span className="font-mono">umount {volume.linuxDevice}</span>
        </li>
        <li>The volume and its data stay. Billing continues.</li>
      </ul>
    </ConfirmDialog>
  );
}
