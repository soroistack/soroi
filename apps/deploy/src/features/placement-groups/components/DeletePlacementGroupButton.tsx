import type { PlacementGroupRow } from "~/features/placement-groups/placement-group-types";
import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";
import { ConfirmDialog } from "~/ui/ConfirmDialog";
import { IconButton } from "~/ui/IconButton";

function messageOf(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

// Plans the delete first, so the dialog shows the plan's exact effects before anything runs.
export function DeletePlacementGroupButton({
  group,
}: {
  group: PlacementGroupRow;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [planned, setPlanned] = useState<{
    id: string;
    effects: string[];
  } | null>(null);
  const plan = useMutation(trpc.placementGroups.plan.mutationOptions());
  const confirm = useMutation(trpc.placementGroups.confirm.mutationOptions());
  const reject = useMutation(trpc.operations.reject.mutationOptions());
  const executed = useRef(false);
  const occupied = group.serverCount > 0;

  async function openPlan() {
    try {
      const result = await plan.mutateAsync({
        operation: "placement_group.delete",
        input: { id: group.id },
      });
      executed.current = false;
      setPlanned({ id: result.plan.id, effects: result.plan.effects });
    } catch (error) {
      toast.error(messageOf(error, "Orbit could not plan the delete."));
    }
  }

  async function runPlan(planId: string) {
    try {
      await confirm.mutateAsync({ planId });
      executed.current = true;
    } catch (error) {
      toast.error(messageOf(error, "Delete failed. Try again."));
      throw error;
    }
    await queryClient.invalidateQueries({
      queryKey: trpc.placementGroups.list.queryKey(),
    });
    toast.success(`Placement group "${group.name}" deleted.`);
  }

  return (
    <>
      <IconButton
        size="sm"
        label={
          occupied
            ? `Placement group ${group.name} has servers and cannot be deleted`
            : `Delete placement group ${group.name}`
        }
        icon={<Trash2 />}
        disabled={occupied || plan.isPending}
        onClick={() => void openPlan()}
      />
      {planned ? (
        <ConfirmDialog
          open
          onOpenChange={(next) => {
            if (next) return;
            // A cancelled plan is rejected, so it does not wait in the approvals list.
            if (!executed.current) reject.mutate({ planId: planned.id });
            setPlanned(null);
          }}
          title={`Delete placement group "${group.name}"?`}
          description="This happens:"
          confirmLabel="Delete placement group"
          tone="danger"
          onConfirm={() => runPlan(planned.id)}
        >
          <ul className="text-fg flex list-disc flex-col gap-1.5 pl-5 text-sm">
            {planned.effects.map((effect) => (
              <li key={effect}>{effect}</li>
            ))}
          </ul>
        </ConfirmDialog>
      ) : null}
    </>
  );
}
