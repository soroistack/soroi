import type { PlanCost } from "~/features/operations/operations";
import { formatCents } from "~/features/billing/format-money";

interface PlanSummaryProps {
  effects: readonly string[];
  // Shown only for paid plans.
  cost?: PlanCost | null;
}

// The exact effects and the monthly price of a plan, shown before the person confirms it.
export function PlanSummary({ effects, cost }: PlanSummaryProps) {
  return (
    <div className="flex flex-col gap-4">
      <ul className="text-fg flex list-disc flex-col gap-1.5 pl-5 text-sm">
        {effects.map((effect) => (
          <li key={effect}>{effect}</li>
        ))}
      </ul>
      {cost && cost.lines.length > 0 ? (
        <dl className="border-line rounded-control bg-raised/40 flex flex-col gap-2 border px-3 py-2.5 text-sm">
          {cost.lines.map((line) => (
            <div key={line.label} className="flex justify-between gap-4">
              <dt className="text-fg-muted">{line.label}</dt>
              <dd className="text-fg font-mono tabular-nums">
                {formatCents(line.monthlyCents)}
              </dd>
            </div>
          ))}
          <div className="border-line flex justify-between gap-4 border-t pt-2">
            <dt className="text-fg font-medium">Per month, at most</dt>
            <dd className="text-fg font-mono font-medium tabular-nums">
              {formatCents(cost.monthlyCents)}
            </dd>
          </div>
        </dl>
      ) : null}
    </div>
  );
}
