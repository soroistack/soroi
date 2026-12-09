import type { ServerDetailData } from "~/features/servers/server-outputs";
import { useT } from "~/features/i18n/use-t";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Switch } from "~/ui/Switch";

interface BackupsToggleProps {
  server: ServerDetailData;
  onPlanStarted: (planId: string) => void;
}

export function BackupsToggle({ server, onPlanStarted }: BackupsToggleProps) {
  const t = useT();
  const trpc = useTRPC();
  const flow = usePlannedChange(trpc.servers, {
    onExecuted: ({ plan }) => onPlanStarted(plan.id),
  });

  return (
    <>
      <Switch
        checked={server.backups}
        disabled={flow.planning || server.locked}
        aria-label={t("servers.backupsToggle.dailyBackups")}
        onCheckedChange={(checked) =>
          void flow.start({
            operation: checked
              ? "server.enable_backups"
              : "server.disable_backups",
            input: { id: server.id },
          })
        }
      />
      <PlanConfirmDialog
        change={flow}
        confirmLabel={
          server.backups
            ? t("servers.backupsToggle.turnOffAndDelete")
            : t("servers.backupsToggle.turnOnBackups")
        }
      />
    </>
  );
}
