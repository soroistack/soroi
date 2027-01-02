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
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { POWER_COMMAND_LABELS } from "~/features/servers/servers";
import { useCanManage } from "~/features/workspaces/components/use-can-manage";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { DropdownMenu } from "~/ui/DropdownMenu";

interface PowerMenuProps {
  server: ServerDetailData;
  onPlanStarted: (planId: string) => void;
}

export function PowerMenu({ server, onPlanStarted }: PowerMenuProps) {
  const trpc = useTRPC();
  const canManage = useCanManage();
  const flow = usePlannedChange(trpc.servers, {
    onExecuted: ({ plan }) => onPlanStarted(plan.id),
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
          item("poweron", Power, canManage && off),
          item("shutdown", PowerOff, canManage && running),
          item("reboot", RefreshCw, canManage && running),
          { kind: "separator" },
          { kind: "label", label: "Cuts the power at once" },
          item("reset", RotateCcw, running, "danger"),
          item("poweroff", Zap, !off, "danger"),
        ]}
      />
      <PlanConfirmDialog
        change={flow}
        confirmLabel={(plan) =>
          plan.summary.startsWith("Reset") ? "Reset server" : "Power off server"
        }
      />
    </>
  );
}
