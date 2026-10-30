import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { ConfirmDialog } from "~/ui/ConfirmDialog";

interface PowerOffServersButtonProps {
  workspaceId: string;
  workspaceName: string;
}

export function PowerOffServersButton({
  workspaceId,
  workspaceName,
}: PowerOffServersButtonProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const powerOff = useMutation(
    trpc.admin.workspaces.powerOffServers.mutationOptions(),
  );

  async function confirm() {
    let result;
    try {
      result = await powerOff.mutateAsync({ workspaceId });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Try again.");
      throw error;
    }
    await queryClient.invalidateQueries({ queryKey: trpc.admin.pathKey() });
    if (result.failed > 0) {
      toast.error(
        `${result.poweredOff} servers powered off, ${result.failed} failed. Check the activity log.`,
      );
    } else {
      toast.success(
        result.poweredOff === 0
          ? "No server was running."
          : `${result.poweredOff} servers powered off.`,
      );
    }
  }

  return (
    <ConfirmDialog
      trigger={<Button variant="danger">Power off servers</Button>}
      title={`Power off every server of ${workspaceName}?`}
      description="Orbit cuts power to each running server through a system plan. Data stays, billing continues, and members can start servers again unless the workspace is suspended."
      confirmLabel="Power off servers"
      confirmText={workspaceName}
      tone="danger"
      onConfirm={confirm}
    />
  );
}
