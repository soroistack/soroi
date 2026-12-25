import type { Plan } from "~/features/operations/operations";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { formatPlanCost } from "~/features/approvals/approvals";
import { ApproveButton } from "~/features/approvals/components/ApproveButton";
import { ExpiryCountdown } from "~/features/approvals/components/ExpiryCountdown";
import { PlanActorBadge } from "~/features/approvals/components/PlanActorBadge";
import { Badge } from "~/ui/Badge";
import { Checkbox } from "~/ui/Checkbox";
import { StatusDot } from "~/ui/StatusDot";

export function ApprovalRow({
  plan,
  agentNames,
  selected,
  onSelectedChange,
}: {
  plan: Plan;
  agentNames: Record<string, string>;
  selected: boolean;
  onSelectedChange: (selected: boolean) => void;
}) {
  return (
    <div className="hover:bg-raised/50 flex items-center gap-3 px-4 transition-colors sm:px-5">
      <Checkbox
        aria-label={`Select "${plan.summary}"`}
        checked={selected}
        onCheckedChange={(checked) => onSelectedChange(checked)}
      />
      <Link
        to="/approvals/$planId"
        params={{ planId: plan.id }}
        className="group flex min-w-0 flex-1 items-center gap-4 py-4"
      >
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex items-start gap-2 sm:items-center">
            <StatusDot
              status="pending_approval"
              showLabel={false}
              className="mt-2 sm:mt-0"
            />
            <span className="text-fg min-w-0 font-medium break-words sm:truncate">
              {plan.summary}
            </span>
          </div>
          <ul className="text-fg-muted flex flex-col gap-1 text-sm break-words">
            {plan.effects
              .filter((effect) => effect !== plan.summary)
              .map((effect) => (
                <li key={effect}>{effect}</li>
              ))}
          </ul>
          <div className="text-fg-muted flex flex-wrap items-center gap-2 text-sm">
            <PlanActorBadge actor={plan.actor} agentNames={agentNames} />
            {plan.destructive ? <Badge tone="danger">Destructive</Badge> : null}
            {plan.paid ? <Badge tone="flare">Paid</Badge> : null}
            <ExpiryCountdown expiresAt={plan.expiresAt} />
          </div>
        </div>
        <span className="text-fg shrink-0 text-right font-mono text-sm tabular-nums">
          {formatPlanCost(plan.cost)}
        </span>
        <ChevronRight
          aria-hidden
          className="text-fg-subtle group-hover:text-fg hidden size-4 shrink-0 transition-colors sm:block"
        />
      </Link>
      <ApproveButton plan={plan} instant size="sm" />
    </div>
  );
}
