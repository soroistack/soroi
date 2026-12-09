import type { DatabaseDetailData } from "~/features/databases/database-types";
import { ActionProgress } from "~/features/operations/components/ActionProgress";
import { Card } from "~/ui/Card";
import { ProgressBar } from "~/ui/ProgressBar";
import { useT } from "~/features/i18n/use-t";

interface SetupProgressProps {
  database: DatabaseDetailData;
  planId: string | null;
  onDone: () => void;
}

// Hetzner work streams from the plan. After that the server installs Postgres and its agent
// checks in, which Dokkr sees only as the status change.
export function SetupProgress({
  database,
  planId,
  onDone,
}: SetupProgressProps) {
  const t = useT();
  const restoring = database.status === "restoring";
  const busy = database.status === "provisioning" || restoring;
  if (!busy && !planId) return null;

  return (
    <Card
      title={
        restoring
          ? t("databases.setupProgress.restoringYourData")
          : busy
            ? t(
                "databases.setupProgress.settingUpYourDatabase",
              )
            : t("databases.setupProgress.changeInProgress")
      }
      description={
        busy
          ? t(
              "databases.setupProgress.thisTakesAbout5",
            )
          : undefined
      }
    >
      <div className="flex flex-col gap-4">
        {planId ? (
          <ActionProgress
            planId={planId}
            onSettled={() => {
              if (!busy) onDone();
            }}
          />
        ) : null}
        {busy ? (
          <ProgressBar
            tone="flare"
            showValue
            label={
              restoring
                ? t(
                    "databases.setupProgress.copyingDataFromThe",
                  )
                : t(
                    "databases.setupProgress.installingPostgresAndThe",
                  )
            }
          />
        ) : null}
      </div>
    </Card>
  );
}
