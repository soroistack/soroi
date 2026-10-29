import type { PlanCost } from "~/features/operations/operations";
import type { SnapshotRow } from "~/features/snapshots/snapshot-types";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { useSnapshotActions } from "~/features/snapshots/use-snapshot-actions";
import { PlanSummary } from "~/features/volumes/components/PlanSummary";
import { Button } from "~/ui/Button";
import { ConfirmDialog } from "~/ui/ConfirmDialog";

// Keeps an automatic backup as a snapshot. The dialog shows the snapshot price before it runs.
export function ConvertBackupButton({ backup }: { backup: SnapshotRow }) {
  const actions = useSnapshotActions();
  const [planned, setPlanned] = useState<{
    id: string;
    effects: string[];
    cost: PlanCost;
  } | null>(null);
  const executed = useRef(false);

  async function openPlan() {
    try {
      const result = await actions.plan({
        operation: "snapshot.convert_backup",
        input: { id: backup.id },
      });
      if (result.decision.outcome === "reject") {
        toast.error(result.decision.reason);
        return;
      }
      executed.current = false;
      setPlanned({
        id: result.plan.id,
        effects: result.plan.effects,
        cost: result.plan.cost,
      });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Orbit could not plan it.",
      );
    }
  }

  async function run(planId: string) {
    try {
      await actions.confirm(planId);
      executed.current = true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "It failed.");
      throw error;
    }
    toast.success(`Backup "${backup.description}" is now a snapshot.`);
  }

  return (
    <>
      <Button
        size="sm"
        variant="secondary"
        disabled={actions.planning || backup.status !== "available"}
        onClick={() => void openPlan()}
      >
        Keep as snapshot
      </Button>
      {planned ? (
        <ConfirmDialog
          open
          onOpenChange={(next) => {
            if (next) return;
            if (!executed.current) actions.cancel(planned.id);
            setPlanned(null);
          }}
          title={`Keep backup "${backup.description}" as a snapshot?`}
          description="This happens:"
          confirmLabel="Keep as snapshot"
          onConfirm={() => run(planned.id)}
        >
          <PlanSummary effects={planned.effects} cost={planned.cost} />
        </ConfirmDialog>
      ) : null}
    </>
  );
}
