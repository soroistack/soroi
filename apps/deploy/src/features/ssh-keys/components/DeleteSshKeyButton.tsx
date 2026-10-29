import type { SshKeyRow } from "~/features/ssh-keys/ssh-key-types";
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
export function DeleteSshKeyButton({ sshKey }: { sshKey: SshKeyRow }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [planned, setPlanned] = useState<{
    id: string;
    effects: string[];
  } | null>(null);
  const plan = useMutation(trpc.sshKeys.plan.mutationOptions());
  const confirm = useMutation(trpc.sshKeys.confirm.mutationOptions());
  const reject = useMutation(trpc.operations.reject.mutationOptions());
  const executed = useRef(false);

  async function openPlan() {
    try {
      const result = await plan.mutateAsync({
        operation: "ssh_key.delete",
        input: { id: sshKey.id },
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
      queryKey: trpc.sshKeys.list.queryKey(),
    });
    toast.success(`SSH key "${sshKey.name}" deleted.`);
  }

  return (
    <>
      <IconButton
        size="sm"
        label={`Delete SSH key ${sshKey.name}`}
        icon={<Trash2 />}
        disabled={plan.isPending}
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
          title={`Delete SSH key "${sshKey.name}"?`}
          description="This happens:"
          confirmLabel="Delete SSH key"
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
