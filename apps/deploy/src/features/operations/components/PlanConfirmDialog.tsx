import type { PlannedChange } from "~/features/operations/components/use-planned-change";
import type { Plan } from "~/features/operations/operations";
import type { DIALOG_WIDTHS } from "~/ui/dialog-classes";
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
// plan asks the person to type the subject's name. Progress streams while it runs.
export function PlanConfirmDialog({
  change,
  confirmLabel,
  size,
}: PlanConfirmDialogProps) {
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
      description="This happens:"
      confirmLabel={label}
      confirmText={
        plan.destructive && plan.subject.label ? plan.subject.label : undefined
      }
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
