import type { DatabaseDetailData } from "~/features/databases/database-types";
import { HardDriveDownload } from "lucide-react";
import { toast } from "sonner";
import { useT } from "~/features/i18n/use-t";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";

export function BackupNowButton({
  database,
}: {
  database: DatabaseDetailData;
}) {
  const t = useT();
  const trpc = useTRPC();
  const flow = usePlannedChange(trpc.databases, {
    onExecuted: () => {
      toast.success(
        t(
          "databases.backupNowButton.backupStartedItShows",
        ),
      );
    },
  });
  const reachable = ["available", "degraded"].includes(database.status);

  return (
    <>
      <Button
        size="sm"
        disabled={!reachable}
        loading={flow.planning}
        onClick={() =>
          void flow.start({
            operation: "database.backup_now",
            input: { id: database.id, type: "full" },
          })
        }
      >
        <HardDriveDownload />
        {t("databases.backupNowButton.backUpNow")}
      </Button>
      <PlanConfirmDialog
        change={flow}
        confirmLabel={t("databases.backupNowButton.startBackup")}
      />
    </>
  );
}
