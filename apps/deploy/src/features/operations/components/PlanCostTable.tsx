import type { PlanCost } from "~/features/operations/operations";
import { formatCents } from "~/features/billing/format-money";
import { cn } from "~/ui/class-names";

interface PlanCostTableProps {
  cost: PlanCost;
  className?: string;
}

// The monthly cost lines of a plan and their total. Never animated: the person reads it before approving.
export function PlanCostTable({ cost, className }: PlanCostTableProps) {
  if (cost.lines.length === 0) return null;
  return (
    <dl
      className={cn(
        "border-line bg-raised/40 rounded-control flex flex-col gap-1.5 border px-3 py-2.5 text-sm",
        className,
      )}
    >
      {cost.lines.map((line, index) => (
        <div
          key={`${index}:${line.label}`}
          className="flex justify-between gap-4"
        >
          <dt className="text-fg-muted">{line.label}</dt>
          <dd className="text-fg font-mono tabular-nums">
            {formatCents(line.monthlyCents)}
          </dd>
        </div>
      ))}
      <div className="border-line flex justify-between gap-4 border-t pt-1.5">
        <dt className="text-fg font-medium">Per month, excl. VAT</dt>
        <dd className="text-fg font-mono font-medium tabular-nums">
          {formatCents(cost.monthlyCents)}
        </dd>
      </div>
    </dl>
  );
}
