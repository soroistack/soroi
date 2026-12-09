import type { SharedPostgresDetail } from "~/features/app-databases/server/service";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { formatMb } from "~/features/app-databases/app-databases";
import { useT } from "~/features/i18n/use-t";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";

// Shown only while the instance holds no database and no restored copy.
export function RemoveSharedPostgresCard({
  detail,
}: {
  detail: SharedPostgresDetail;
}) {
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const flow = usePlannedChange(trpc.appDatabases, {
    onExecuted: async () => {
      await queryClient.invalidateQueries({
        queryKey: trpc.appDatabases.pathKey(),
      });
      toast.success("The shared Postgres is being removed.");
      await navigate({ to: "/databases" });
    },
  });
  if (
    detail.databases.length > 0 ||
    detail.restore?.open ||
    detail.status === "removing"
  ) {
    return null;
  }
  return (
    <Card
      title={t("appDatabases.removeSharedPostgresCard.removeThisPostgres")}
      description={`No database is left on it. Removing it frees ${formatMb(detail.memoryMb)} of memory on the server. A database you add later starts a new one.`}
      actions={
        <Button
          size="sm"
          variant="danger"
          loading={flow.planning}
          onClick={() =>
            void flow.start({
              operation: "postgres.remove_instance",
              input: { instanceId: detail.id },
            })
          }
        >
          {t("appDatabases.removeSharedPostgresCard.removePostgres")}
        </Button>
      }
    >
      <PlanConfirmDialog
        change={flow}
        confirmLabel={t("appDatabases.removeSharedPostgresCard.removePostgres")}
      />
    </Card>
  );
}
