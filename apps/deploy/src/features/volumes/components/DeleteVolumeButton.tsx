import type { VolumeDetail } from "~/features/volumes/volume-types";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Tooltip } from "~/ui/Tooltip";

export function DeleteVolumeButton({ volume }: { volume: VolumeDetail }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const change = usePlannedChange(trpc.volumes, {
    onExecuted: async () => {
      toast.success(`Volume "${volume.name}" deleted.`);
      await navigate({ to: "/volumes" });
      await queryClient.invalidateQueries({
        queryKey: trpc.volumes.pathKey(),
      });
    },
  });
  const attached = volume.server !== null || volume.attachedElsewhere;

  const button = (
    <Button
      variant="danger"
      disabled={attached || change.planning}
      onClick={() =>
        void change.start({
          operation: "volume.delete",
          input: { id: volume.id },
        })
      }
    >
      <Trash2 />
      Delete
    </Button>
  );

  return (
    <>
      {attached ? (
        <Tooltip content="Detach the volume before you delete it">
          <span tabIndex={0}>{button}</span>
        </Tooltip>
      ) : (
        button
      )}
      <PlanConfirmDialog change={change} confirmLabel="Delete volume" />
    </>
  );
}
