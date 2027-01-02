import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useCanManage } from "~/features/workspaces/components/use-can-manage";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { ConfirmDialog } from "~/ui/ConfirmDialog";

interface ClearLogsButtonProps {
  appId: string;
  appName: string;
  // Called after the delete, so the view drops the lines it streamed.
  onCleared: () => void;
}

export function ClearLogsButton({
  appId,
  appName,
  onCleared,
}: ClearLogsButtonProps) {
  const trpc = useTRPC();
  const canManage = useCanManage();
  const queryClient = useQueryClient();
  const clear = useMutation(trpc.appLogs.clear.mutationOptions());

  if (!canManage) return null;

  return (
    <ConfirmDialog
      trigger={
        <Button size="sm" variant="ghost">
          <Trash2 aria-hidden />
          Delete logs
        </Button>
      }
      title={`Delete the logs of ${appName}?`}
      description="Soroi Deploy deletes every stored line of this app. The app keeps running, and new lines show up as before."
      confirmLabel="Delete logs"
      tone="danger"
      onConfirm={async () => {
        const result = await clear.mutateAsync({ appId });
        await queryClient.resetQueries({ queryKey: trpc.appLogs.pathKey() });
        onCleared();
        toast(
          `Deleted ${result.deleted} ${result.deleted === 1 ? "line" : "lines"}.`,
        );
      }}
    />
  );
}
