import type { ServerDetailData } from "~/features/servers/server-outputs";
import { PlanConfirmDialog } from "~/features/servers/components/PlanConfirmDialog";
import { useServerPlan } from "~/features/servers/components/use-server-plan";
import { Switch } from "~/ui/Switch";

interface BackupsToggleProps {
  server: ServerDetailData;
  onPlanStarted: (planId: string) => void;
}

export function BackupsToggle({ server, onPlanStarted }: BackupsToggleProps) {
  const flow = useServerPlan({
    onExecuted: ({ planId }) => onPlanStarted(planId),
  });

  return (
    <>
      <Switch
        checked={server.backups}
        disabled={flow.planning || server.locked}
        aria-label="Daily backups"
        onCheckedChange={(checked) =>
          void flow.start({
            operation: checked
              ? "server.enable_backups"
              : "server.disable_backups",
            input: { id: server.id },
          })
        }
      />
      {flow.planned ? (
        <PlanConfirmDialog
          plan={flow.planned}
          confirmLabel={
            server.backups ? "Turn off and delete backups" : "Turn on backups"
          }
          onConfirm={flow.run}
          onClose={flow.close}
        />
      ) : null}
    </>
  );
}
