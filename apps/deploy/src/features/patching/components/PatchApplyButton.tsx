import type { PatchAction } from "~/features/patching/patching";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useT } from "~/features/i18n/use-t";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";

// Plans the patch. The dialog shows exactly what restarts and for how long before anything runs.
export function PatchApplyButton({ action }: { action: PatchAction }) {
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const flow = usePlannedChange(trpc.patching, {
    onExecuted: async () => {
      await queryClient.invalidateQueries({
        queryKey: trpc.patching.pathKey(),
      });
      toast.success(
        action.type === "postgres"
          ? t("patching.patchApplyButton.postgresRestartsOnThe")
          : t("patching.patchApplyButton.theServerRestartsNow"),
      );
    },
  });
  const start = () =>
    void flow.start(
      action.type === "postgres"
        ? {
            operation: "patch.postgres",
            input: { instanceId: action.instanceId },
          }
        : { operation: "patch.reboot", input: { serverId: action.serverId } },
    );

  return (
    <>
      <Button size="sm" loading={flow.planning} onClick={start}>
        {t("patching.patchApplyButton.apply")}
      </Button>
      <PlanConfirmDialog
        change={flow}
        confirmLabel={
          action.type === "postgres"
            ? t("patching.patchApplyButton.restartPostgres")
            : t("patching.patchApplyButton.restartServer")
        }
      />
    </>
  );
}
