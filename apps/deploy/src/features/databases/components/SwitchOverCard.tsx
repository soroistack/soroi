import type { DatabaseDetailData } from "~/features/databases/database-types";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowRightLeft } from "lucide-react";
import { toast } from "sonner";
import { SWITCH_OVER_KEEP_DAYS } from "~/features/databases/databases";
import { useT } from "~/features/i18n/use-t";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { buttonVariants } from "~/ui/button-variants";
import { Card } from "~/ui/Card";

const LIVE_SOURCE = ["available", "degraded", "failed"];

// The copy that can take over: this database if it is a ready restore, else a ready restore of it.
function candidateOf(database: DatabaseDetailData) {
  if (
    database.restoredFrom &&
    database.status === "available" &&
    LIVE_SOURCE.includes(database.restoredFrom.status)
  ) {
    return {
      copyId: database.id,
      copyName: database.name,
      originalName: database.restoredFrom.name,
      onCopyPage: true,
    };
  }
  const ready = database.restores.find(
    (restore) =>
      restore.status === "done" &&
      restore.switchedOverAt === null &&
      restore.targetStatus === "available",
  );
  if (!ready) return null;
  return {
    copyId: ready.targetDatabaseId,
    copyName: ready.targetName,
    originalName: database.name,
    onCopyPage: false,
  };
}

export function SwitchOverCard({ database }: { database: DatabaseDetailData }) {
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const candidate = candidateOf(database);
  const flow = usePlannedChange(trpc.databases, {
    onExecuted: async ({ plan }) => {
      await queryClient.invalidateQueries({
        queryKey: trpc.databases.pathKey(),
      });
      toast.success(
        t(
          "databases.switchOverCard.switchedOverYourApps",
        ),
      );
      if (candidate) {
        await navigate({
          to: "/databases/$databaseId",
          params: { databaseId: candidate.copyId },
          search: { plan: plan.id },
        });
      }
    },
  });
  if (!candidate) return null;

  return (
    <>
      <Card
        brackets={false}
        className="border-ion/35"
        title={
          candidate.onCopyPage
            ? t("databases.switchOverCard.isCopy|This is a restored copy of \"{name}\"", { name: candidate.originalName })
            : t("databases.switchOverCard.ready|Restored copy \"{name}\" is ready", { name: candidate.copyName })
        }
        description={t("databases.switchOverCard.description|Check the data in it first. Switching over gives the copy the name and private address of \"{name}\", so your apps reach it without changes. \"{name}\" stops and stays for {days} days.", { name: candidate.originalName, days: SWITCH_OVER_KEEP_DAYS })}
        actions={
          <>
            {candidate.onCopyPage ? null : (
              <Link
                to="/databases/$databaseId"
                params={{ databaseId: candidate.copyId }}
                className={buttonVariants({ variant: "ghost", size: "sm" })}
              >
                {t("databases.switchOverCard.openCopy")}
              </Link>
            )}
            <Button
              size="sm"
              variant="primary"
              loading={flow.planning}
              onClick={() =>
                void flow.start({
                  operation: "database.switch_over",
                  input: { id: candidate.copyId },
                })
              }
            >
              <ArrowRightLeft />
              {t("databases.switchOverCard.switchOver")}
            </Button>
          </>
        }
      />
      <PlanConfirmDialog
        change={flow}
        confirmLabel={t("databases.switchOverCard.switchOver")}
      />
    </>
  );
}
