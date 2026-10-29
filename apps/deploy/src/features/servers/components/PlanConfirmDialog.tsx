import type { PlannedChange } from "~/features/servers/server-outputs";
import { formatCents } from "~/features/billing/format-money";
import { ConfirmDialog } from "~/ui/ConfirmDialog";

interface PlanConfirmDialogProps {
  plan: PlannedChange;
  confirmLabel: string;
  // The user types this, e.g. the server name, before a delete.
  confirmText?: string;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}

// Shows the plan's exact effects and monthly cost before anything runs.
export function PlanConfirmDialog({
  plan,
  confirmLabel,
  confirmText,
  onConfirm,
  onClose,
}: PlanConfirmDialogProps) {
  return (
    <ConfirmDialog
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={`${plan.summary}?`}
      description="This happens:"
      confirmLabel={confirmLabel}
      confirmText={confirmText}
      tone={plan.destructive ? "danger" : "primary"}
      onConfirm={onConfirm}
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
            <dt className="text-fg font-medium">Per month</dt>
            <dd className="text-fg font-mono font-medium tabular-nums">
              {formatCents(plan.cost.monthlyCents)}
            </dd>
          </div>
        </dl>
      ) : null}
    </ConfirmDialog>
  );
}
