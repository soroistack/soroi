import type { PlannedChange } from "~/features/operations/components/use-planned-change";
import type { Plan } from "~/features/operations/operations";
import { formatCents } from "~/features/billing/format-money";
import { ActionProgress } from "~/features/operations/components/ActionProgress";
import { ConfirmDialog } from "~/ui/ConfirmDialog";

interface PlanConfirmDialogProps {
  change: PlannedChange;
  // Names the result, e.g. "Delete server". A function picks it per plan.
  confirmLabel: string | ((plan: Plan) => string);
}

// Shows the plan's exact effects and monthly cost before anything runs. A destructive
// plan asks the person to type the subject's name. Progress streams while it runs.
export function PlanConfirmDialog({
  change,
  confirmLabel,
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
      onConfirm={change.run}
    >
      <ul className="text-fg flex list-disc flex-col gap-1.5 pl-5 text-sm">
        {plan.effects.map((effect) => (
          <li key={effect}>{effect}</li>
        ))}
      </ul>
      {plan.cost.lines.length > 0 ? (
        <dl className="border-line bg-raised/40 rounded-control flex flex-col gap-1.5 border px-3 py-2.5 text-sm">
          {plan.cost.lines.map((line) => (
            <div key={line.label} className="flex justify-between gap-4">
              <dt className="text-fg-muted">{line.label}</dt>
              <dd className="text-fg font-mono tabular-nums">
                {formatCents(line.monthlyCents)}
              </dd>
            </div>
          ))}
          <div className="border-line flex justify-between gap-4 border-t pt-1.5">
            <dt className="text-fg font-medium">Per month, excl. VAT</dt>
            <dd className="text-fg font-mono font-medium tabular-nums">
              {formatCents(plan.cost.monthlyCents)}
            </dd>
          </div>
        </dl>
      ) : null}
      {change.running ? <ActionProgress planId={plan.id} /> : null}
    </ConfirmDialog>
  );
}
