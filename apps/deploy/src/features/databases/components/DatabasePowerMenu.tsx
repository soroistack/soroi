import type { DatabaseDetailData } from "~/features/databases/database-types";
import { ChevronDown, Power, RefreshCw } from "lucide-react";
import { useT } from "~/features/i18n/use-t";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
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
  const t = useT();
  const trpc = useTRPC();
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
            {t("databases.databasePowerMenu.power")}
            <ChevronDown />
          </Button>
        }
        items={[
          {
            kind: "label",
            label: t(
              "databases.databasePowerMenu.connectionsDropForA",
            ),
          },
          {
            label: t(
              "databases.databasePowerMenu.restartPostgres",
            ),
            icon: RefreshCw,
            disabled: !reachable || flow.planning,
            onSelect: () =>
              void flow.start({
                operation: "database.restart",
                input: { id: database.id },
              }),
          },
        ]}
      />
      <PlanConfirmDialog
        change={flow}
        confirmLabel={t("databases.databasePowerMenu.restartDatabase")}
      />
    </>
  );
}
