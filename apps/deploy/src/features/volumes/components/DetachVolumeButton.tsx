import type { VolumeDetail } from "~/features/volumes/volume-types";
import { useQueryClient } from "@tanstack/react-query";
import { Unlink } from "lucide-react";
import { toast } from "sonner";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { ConfirmDialog } from "~/ui/ConfirmDialog";

// Detach is free and runs as soon as it is planned, so this dialog warns before planning.
export function DetachVolumeButton({ volume }: { volume: VolumeDetail }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const serverName = volume.server?.name ?? "the server";
  const change = usePlannedChange(trpc.volumes, {
    onExecuted: async () => {
      toast.success(`Volume detached from ${serverName}.`);
      await queryClient.invalidateQueries({
        queryKey: trpc.volumes.pathKey(),
      });
    },
  });

  return (
    <>
      <ConfirmDialog
        trigger={
          <Button variant="secondary">
            <Unlink />
            Detach
          </Button>
        }
        title={`Detach "${volume.name}" from ${serverName}?`}
        confirmLabel="Detach volume"
        onConfirm={async () => {
          await change.start({
            operation: "volume.detach",
            input: { id: volume.id },
          });
        }}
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
      <PlanConfirmDialog change={change} confirmLabel="Detach volume" />
    </>
  );
}
