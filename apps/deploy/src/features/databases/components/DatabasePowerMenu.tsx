import type { DatabaseDetailData } from "~/features/databases/database-types";
import { ChevronDown, Power, RefreshCw } from "lucide-react";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useCanManage } from "~/features/workspaces/components/use-can-manage";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { DropdownMenu } from "~/ui/DropdownMenu";

interface DatabasePowerMenuProps {
  database: DatabaseDetailData;
  onPlanStarted: (planId: string) => void;
}

export function DatabasePowerMenu({
  database,
  onPlanStarted,
}: DatabasePowerMenuProps) {
  const trpc = useTRPC();
  const canManage = useCanManage();
  const flow = usePlannedChange(trpc.databases, {
    onExecuted: ({ plan }) => onPlanStarted(plan.id),
  });
  const reachable = ["available", "degraded"].includes(database.status);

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
          { kind: "label", label: "Connections drop for a few seconds" },
          {
            label: "Restart Postgres",
            icon: RefreshCw,
            disabled: !canManage || !reachable || flow.planning,
            onSelect: () =>
              void flow.start({
                operation: "database.restart",
                input: { id: database.id },
              }),
          },
        ]}
      />
      <PlanConfirmDialog change={flow} confirmLabel="Restart database" />
    </>
  );
}
