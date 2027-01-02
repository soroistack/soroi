import type { DatabaseDetailData } from "~/features/databases/database-types";
import { useQueryClient } from "@tanstack/react-query";
import { HardDriveDownload } from "lucide-react";
import { toast } from "sonner";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useCanManage } from "~/features/workspaces/components/use-can-manage";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";

export function BackupNowButton({
  database,
}: {
  database: DatabaseDetailData;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const canManage = useCanManage();
  const flow = usePlannedChange(trpc.databases, {
    onExecuted: async () => {
      await queryClient.invalidateQueries({
        queryKey: trpc.databases.backups.queryKey(),
      });
      toast.success("Backup started. It is in the list, ready when it ends.");
    },
  });
  const reachable = ["available", "degraded"].includes(database.status);

  if (!canManage) return null;

  return (
    <>
      <Button
        size="sm"
        disabled={!reachable}
        loading={flow.planning}
        onClick={() =>
          void flow.start({
            operation: "database.backup_now",
            input: { id: database.id },
          })
        }
      >
        <HardDriveDownload />
        Back up now
      </Button>
      <PlanConfirmDialog change={flow} confirmLabel="Start backup" />
    </>
  );
}
