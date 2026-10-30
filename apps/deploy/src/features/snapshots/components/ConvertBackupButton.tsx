import type { SnapshotRow } from "~/features/snapshots/snapshot-types";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";

// Keeps an automatic backup as a snapshot. The dialog shows the snapshot price before it runs.
export function ConvertBackupButton({ backup }: { backup: SnapshotRow }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const change = usePlannedChange(trpc.snapshots, {
    onExecuted: async () => {
      await queryClient.invalidateQueries({
        queryKey: trpc.snapshots.list.queryKey(),
      });
      toast.success(`Backup "${backup.description}" is now a snapshot.`);
    },
  });

  return (
    <>
      <Button
        size="sm"
        variant="secondary"
        disabled={change.planning || backup.status !== "available"}
        onClick={() =>
          void change.start({
            operation: "snapshot.convert_backup",
            input: { id: backup.id },
          })
        }
      >
        Keep as snapshot
      </Button>
      <PlanConfirmDialog change={change} confirmLabel="Keep as snapshot" />
    </>
  );
}
