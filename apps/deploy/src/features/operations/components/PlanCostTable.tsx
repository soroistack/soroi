import type { PlanCost } from "~/features/operations/operations";
import { formatCents } from "~/features/billing/format-money";
import { useT } from "~/features/i18n/use-t";
import { cn } from "~/ui/class-names";

interface PlanCostTableProps {
  cost: PlanCost;
  className?: string;
}

function lineAmount(line: PlanCost["lines"][number]) {
  if (!line.oneOffCents) return formatCents(line.monthlyCents);
  const once = `${formatCents(line.oneOffCents)} now`;
  return line.monthlyCents > 0
    ? `${once} + ${formatCents(line.monthlyCents)}/mo`
    : once;
}

// The cost lines of a plan and their totals. Never animated: the person reads it before approving.
export function PlanCostTable({ cost, className }: PlanCostTableProps) {
  const t = useT();
  if (cost.lines.length === 0) return null;
  const oneOff = cost.oneOffCents ?? 0;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <dl className="border-line bg-raised/40 rounded-control flex flex-col gap-1.5 border px-3 py-2.5 text-sm">
        {cost.lines.map((line, index) => (
          <div
            key={`${index}:${line.label}`}
            className="flex justify-between gap-4"
          >
            <dt className="text-fg-muted">{line.label}</dt>
            <dd className="text-fg font-mono tabular-nums">
              {lineAmount(line)}
            </dd>
          </div>
        ))}
        {oneOff > 0 ? (
          <div className="border-line flex justify-between gap-4 border-t pt-1.5">
            <dt className="text-fg font-medium">
              {t("operations.planCostTable.chargedNowOnceExcl")}
            </dt>
            <dd className="text-fg font-mono font-medium tabular-nums">
              {formatCents(oneOff)}
            </dd>
          </div>
        ) : null}
        {oneOff === 0 || cost.monthlyCents > 0 ? (
          <div
            className={cn(
              "flex justify-between gap-4",
              oneOff === 0 && "border-line border-t pt-1.5",
            )}
          >
            <dt className="text-fg font-medium">
              {t("operations.planCostTable.perMonthExclVat")}
            </dt>
            <dd className="text-fg font-mono font-medium tabular-nums">
              {formatCents(cost.monthlyCents)}
            </dd>
          </div>
        ) : null}
      </dl>
      {oneOff > 0 ? (
        <p className="text-fg-subtle text-xs">
          {t("operations.planCostTable.vatIsAddedAt")}
        </p>
      ) : null}
    </div>
  );
}
