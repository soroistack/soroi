import type { LucideIcon } from "lucide-react";
import type { ServerDetailData } from "~/features/servers/server-outputs";
import type { PowerCommand } from "~/features/servers/servers";
import type { DropdownMenuItem } from "~/ui/DropdownMenu";
import {
  ChevronDown,
  Power,
  PowerOff,
  RefreshCw,
  RotateCcw,
  Zap,
} from "lucide-react";
import { PlanConfirmDialog } from "~/features/servers/components/PlanConfirmDialog";
import { useServerPlan } from "~/features/servers/components/use-server-plan";
import { POWER_COMMAND_LABELS } from "~/features/servers/servers";
import { Button } from "~/ui/Button";
import { DropdownMenu } from "~/ui/DropdownMenu";

interface PowerMenuProps {
  server: ServerDetailData;
  onPlanStarted: (planId: string) => void;
}

export function PowerMenu({ server, onPlanStarted }: PowerMenuProps) {
  const flow = useServerPlan({
    onExecuted: ({ planId }) => onPlanStarted(planId),
  });
  const off = server.status === "off";
  const running = server.status === "running";
  const busy = server.locked || flow.planning;

  const item = (
    command: PowerCommand,
    icon: LucideIcon,
    enabled: boolean,
    tone?: "danger",
  ): DropdownMenuItem => ({
    label: POWER_COMMAND_LABELS[command],
    icon,
    tone,
    disabled: busy || !enabled,
    onSelect: () =>
      void flow.start({
        operation: "server.power",
        input: { id: server.id, command },
      }),
  });

  return (
    <>
      <DropdownMenu
        trigger={
          <Button variant="secondary" loading={flow.planning}>
            <Power />
            Power
            <ChevronDown />
          </Button>
        }
        items={[
          item("poweron", Power, off),
          item("shutdown", PowerOff, running),
          item("reboot", RefreshCw, running),
          { kind: "separator" },
          { kind: "label", label: "Cuts the power at once" },
          item("reset", RotateCcw, running, "danger"),
          item("poweroff", Zap, !off, "danger"),
        ]}
      />
      {flow.planned ? (
        <PlanConfirmDialog
          plan={flow.planned}
          confirmLabel={
            flow.planned.summary.startsWith("Reset")
              ? "Reset server"
              : "Power off server"
          }
          onConfirm={flow.run}
          onClose={flow.close}
        />
      ) : null}
    </>
  );
}
