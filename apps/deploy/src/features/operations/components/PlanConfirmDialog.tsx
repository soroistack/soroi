import type { PlannedChange } from "~/features/operations/components/use-planned-change";
import type { Plan } from "~/features/operations/operations";
import type { DIALOG_WIDTHS } from "~/ui/dialog-classes";
import { useT } from "~/features/i18n/use-t";
import { ActionProgress } from "~/features/operations/components/ActionProgress";
import { PlanCostTable } from "~/features/operations/components/PlanCostTable";
import { PlanEffects } from "~/features/operations/components/PlanEffects";
import { ConfirmDialog } from "~/ui/ConfirmDialog";

interface PlanConfirmDialogProps {
  change: PlannedChange;
  // Names the result, e.g. "Delete server". A function picks it per plan.
  confirmLabel: string | ((plan: Plan) => string);
  size?: keyof typeof DIALOG_WIDTHS;
}

// Shows the plan's exact effects and monthly cost before anything runs. A destructive
// plan gets a red confirm button. Progress streams while it runs.
export function PlanConfirmDialog({
  change,
  confirmLabel,
  size,
}: PlanConfirmDialogProps) {
  const t = useT();
  const plan = change.planned;
  if (!plan) return null;
  const label =
    typeof confirmLabel === "function" ? confirmLabel(plan) : confirmLabel;
  return (
    <ConfirmDialog
      open
      onOpenChange={(next) => {
        if (!next) change.close();
      }}
      title={`${plan.summary}?`}
      description={t("operations.planConfirmDialog.thisHappens")}
      confirmLabel={label}
      tone={plan.destructive ? "danger" : "primary"}
      size={size}
      onConfirm={change.run}
    >
      <PlanEffects plan={plan} />
      <PlanCostTable cost={plan.cost} />
      {change.running ? <ActionProgress planId={plan.id} /> : null}
    </ConfirmDialog>
  );
}
