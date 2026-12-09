import type { DatabaseDetailData } from "~/features/databases/database-types";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useT } from "~/features/i18n/use-t";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";

export function DeleteDatabaseCard({
  database,
}: {
  database: DatabaseDetailData;
}) {
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const flow = usePlannedChange(trpc.databases, {
    onExecuted: async () => {
      await queryClient.invalidateQueries({
        queryKey: trpc.databases.list.queryKey(),
      });
      toast.success(
        t("databases.deleteDatabaseCard.deleted|Database \"{name}\" deleted. Its backups stay for {days} days.", {
          name: database.name,
          days: database.backupRetentionDays,
        }),
      );
      await navigate({ to: "/databases" });
    },
  });

  return (
    <>
      <Card
        title={t("databases.deleteDatabaseCard.dangerZone")}
        className="border-danger/25"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-0.5">
            <span className="text-fg text-sm font-medium">
              {t("databases.deleteDatabaseCard.deleteDatabase")}
            </span>
            <span className="text-fg-muted text-sm">
              {t("databases.deleteDatabaseCard.deletesTheServerAnd", {
                backupRetentionDays: database.backupRetentionDays,
              })}
            </span>
          </div>
          <Button
            variant="danger"
            className="shrink-0"
            disabled={database.status === "deleting"}
            loading={flow.planning}
            onClick={() =>
              void flow.start({
                operation: "database.delete",
                input: { id: database.id },
              })
            }
          >
            <Trash2 />
            {t("databases.deleteDatabaseCard.deleteDatabase")}
          </Button>
        </div>
      </Card>
      <PlanConfirmDialog
        change={flow}
        confirmLabel={t("databases.deleteDatabaseCard.deleteDatabase")}
      />
    </>
  );
}
