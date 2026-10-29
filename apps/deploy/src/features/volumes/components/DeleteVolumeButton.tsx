import type { VolumeDetail } from "~/features/volumes/volume-types";
import { useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PlanSummary } from "~/features/volumes/components/PlanSummary";
import { useVolumeActions } from "~/features/volumes/use-volume-actions";
import { Button } from "~/ui/Button";
import { ConfirmDialog } from "~/ui/ConfirmDialog";
import { Tooltip } from "~/ui/Tooltip";

// Plans the delete first, so the dialog shows the plan's exact effects before anything runs.
export function DeleteVolumeButton({ volume }: { volume: VolumeDetail }) {
  const actions = useVolumeActions();
  const navigate = useNavigate();
  const [planned, setPlanned] = useState<{
    id: string;
    effects: string[];
  } | null>(null);
  const executed = useRef(false);
  const attached = volume.server !== null || volume.attachedElsewhere;

  async function openPlan() {
    try {
      const result = await actions.plan({
        operation: "volume.delete",
        input: { id: volume.id },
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
    toast.success(`Volume "${volume.name}" deleted.`);
    await navigate({ to: "/volumes" });
  }

  const button = (
    <Button
      variant="danger"
      disabled={attached || actions.planning}
      onClick={() => void openPlan()}
    >
      <Trash2 />
      Delete
    </Button>
  );

  return (
    <>
      {attached ? (
        <Tooltip content="Detach the volume before you delete it">
          <span tabIndex={0}>{button}</span>
        </Tooltip>
      ) : (
        button
      )}
      {planned ? (
        <ConfirmDialog
          open
          onOpenChange={(next) => {
            if (next) return;
            if (!executed.current) actions.cancel(planned.id);
            setPlanned(null);
          }}
          title={`Delete volume "${volume.name}"?`}
          description="This happens:"
          confirmLabel="Delete volume"
          confirmText={volume.name}
          tone="danger"
          onConfirm={() => run(planned.id)}
        >
          <PlanSummary effects={planned.effects} />
        </ConfirmDialog>
      ) : null}
    </>
  );
}
