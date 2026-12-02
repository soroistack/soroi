import type { DatabaseDetailData } from "~/features/databases/database-types";
import { ActionProgress } from "~/features/operations/components/ActionProgress";
import { Card } from "~/ui/Card";
import { ProgressBar } from "~/ui/ProgressBar";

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
  const restoring = database.status === "restoring";
  const busy = database.status === "provisioning" || restoring;
  if (!busy && !planId) return null;

  return (
    <Card
      title={
        restoring
          ? "Restoring your data"
          : busy
            ? "Setting up your database"
            : "Change in progress"
      }
      description={
        busy
          ? "This takes about 5 minutes. You can leave this page. The status turns to Running when it is ready."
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
                ? "Copying data from the backups"
                : "Installing Postgres and the Soroi Deploy agent"
            }
          />
        ) : null}
      </div>
    </Card>
  );
}
