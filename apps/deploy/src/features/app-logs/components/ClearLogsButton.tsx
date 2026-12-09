import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useT } from "~/features/i18n/use-t";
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
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const clear = useMutation(trpc.appLogs.clear.mutationOptions());

  return (
    <ConfirmDialog
      trigger={
        <Button size="sm" variant="ghost">
          <Trash2 aria-hidden />
          {t("appLogs.clearLogsButton.deleteLogs")}
        </Button>
      }
      title={`Delete the logs of ${appName}?`}
      description={t("appLogs.clearLogsButton.soroiDeployDeletesEvery")}
      confirmLabel={t("appLogs.clearLogsButton.deleteLogs")}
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
