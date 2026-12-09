import type { LucideIcon } from "lucide-react";
import type { MessageKey } from "~/features/i18n/messages";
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
import { useT } from "~/features/i18n/use-t";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { DropdownMenu } from "~/ui/DropdownMenu";

const POWER_LABEL_KEYS: Record<PowerCommand, MessageKey> = {
  poweron: "servers.power.poweron",
  shutdown: "servers.power.shutdown",
  reboot: "servers.power.reboot",
  reset: "servers.power.reset",
  poweroff: "servers.power.poweroff",
};

interface PowerMenuProps {
  server: ServerDetailData;
  onPlanStarted: (planId: string) => void;
}

export function PowerMenu({ server, onPlanStarted }: PowerMenuProps) {
  const t = useT();
  const trpc = useTRPC();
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
    label: t(POWER_LABEL_KEYS[command]),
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
            {t("servers.powerMenu.power")}
            <ChevronDown />
          </Button>
        }
        items={[
          item("poweron", Power, off),
          item("shutdown", PowerOff, running),
          item("reboot", RefreshCw, running),
          { kind: "separator" },
          { kind: "label", label: t("servers.powerMenu.cutsThePowerAt") },
          item("reset", RotateCcw, running, "danger"),
          item("poweroff", Zap, !off, "danger"),
        ]}
      />
      <PlanConfirmDialog
        change={flow}
        confirmLabel={(plan) =>
          plan.summary.startsWith("Reset")
            ? t("servers.powerMenu.resetServer")
            : t("servers.powerMenu.powerOffServer")
        }
      />
    </>
  );
}
