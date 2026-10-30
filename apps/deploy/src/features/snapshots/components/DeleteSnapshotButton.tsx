import type { SnapshotRow } from "~/features/snapshots/snapshot-types";
import { useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { IconButton } from "~/ui/IconButton";

export function DeleteSnapshotButton({ snapshot }: { snapshot: SnapshotRow }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const change = usePlannedChange(trpc.snapshots, {
    onExecuted: async () => {
      await queryClient.invalidateQueries({
        queryKey: trpc.snapshots.list.queryKey(),
      });
      toast.success(`Snapshot "${snapshot.description}" deleted.`);
    },
  });

  return (
    <>
      <IconButton
        size="sm"
        label={`Delete snapshot ${snapshot.description}`}
        icon={<Trash2 />}
        disabled={change.planning}
        onClick={() =>
          void change.start({
            operation: "snapshot.delete",
            input: { id: snapshot.id },
          })
        }
      />
      <PlanConfirmDialog change={change} confirmLabel="Delete snapshot" />
    </>
  );
}
