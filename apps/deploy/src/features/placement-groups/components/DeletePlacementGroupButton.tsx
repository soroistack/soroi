import type { PlacementGroupRow } from "~/features/placement-groups/placement-group-types";
import { useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { IconButton } from "~/ui/IconButton";

export function DeletePlacementGroupButton({
  group,
}: {
  group: PlacementGroupRow;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const change = usePlannedChange(trpc.placementGroups, {
    onExecuted: async () => {
      await queryClient.invalidateQueries({
        queryKey: trpc.placementGroups.list.queryKey(),
      });
      toast.success(`Placement group "${group.name}" deleted.`);
    },
  });
  const occupied = group.serverCount > 0;

  return (
    <>
      <IconButton
        size="sm"
        label={
          occupied
            ? `Placement group ${group.name} has servers and cannot be deleted`
            : `Delete placement group ${group.name}`
        }
        icon={<Trash2 />}
        disabled={occupied || change.planning}
        onClick={() =>
          void change.start({
            operation: "placement_group.delete",
            input: { id: group.id },
          })
        }
      />
      <PlanConfirmDialog
        change={change}
        confirmLabel="Delete placement group"
      />
    </>
  );
}
