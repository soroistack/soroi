import type { SnapshotRow } from "~/features/snapshots/snapshot-types";
import { useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useSnapshotActions } from "~/features/snapshots/use-snapshot-actions";
import { PlanSummary } from "~/features/volumes/components/PlanSummary";
import { ConfirmDialog } from "~/ui/ConfirmDialog";
import { IconButton } from "~/ui/IconButton";

// Plans the delete first, so the dialog shows the plan's exact effects before anything runs.
export function DeleteSnapshotButton({ snapshot }: { snapshot: SnapshotRow }) {
  const actions = useSnapshotActions();
  const [planned, setPlanned] = useState<{
    id: string;
    effects: string[];
  } | null>(null);
  const executed = useRef(false);

  async function openPlan() {
    try {
      const result = await actions.plan({
        operation: "snapshot.delete",
        input: { id: snapshot.id },
      });
      executed.current = false;
      setPlanned({ id: result.plan.id, effects: result.plan.effects });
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
      toast.error(error instanceof Error ? error.message : "Delete failed.");
      throw error;
    }
    toast.success(`Snapshot "${snapshot.description}" deleted.`);
  }

  return (
    <>
      <IconButton
        size="sm"
        label={`Delete snapshot ${snapshot.description}`}
        icon={<Trash2 />}
        disabled={actions.planning}
        onClick={() => void openPlan()}
      />
      {planned ? (
        <ConfirmDialog
          open
          onOpenChange={(next) => {
            if (next) return;
            if (!executed.current) actions.cancel(planned.id);
            setPlanned(null);
          }}
          title={`Delete snapshot "${snapshot.description}"?`}
          description="This happens:"
          confirmLabel="Delete snapshot"
          tone="danger"
          onConfirm={() => run(planned.id)}
        >
          <PlanSummary effects={planned.effects} />
        </ConfirmDialog>
      ) : null}
    </>
  );
}
