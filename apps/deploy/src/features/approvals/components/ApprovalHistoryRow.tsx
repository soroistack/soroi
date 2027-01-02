import type { WaitingPlan } from "~/features/approvals/approvals";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { formatPlanCost } from "~/features/approvals/approvals";
import { ExpiredButton } from "~/features/approvals/components/ExpiredButton";
import { PlanActorBadge } from "~/features/approvals/components/PlanActorBadge";
import { PlanReviewLabel } from "~/features/approvals/components/PlanReviewLabel";
import { PlanStatusBadge } from "~/features/approvals/components/PlanStatusBadge";

export function ApprovalHistoryRow({
  plan,
  agentNames,
}: {
  plan: WaitingPlan & { reviewerName: string | null };
  agentNames: Record<string, string>;
}) {
  const unfinished =
    plan.review?.approved === true &&
    plan.status !== "approved" &&
    plan.status !== "executed";

  return (
    <div className="hover:bg-raised/50 flex items-center gap-3 px-4 transition-colors sm:px-5">
      <Link
        to="/approvals/$planId"
        params={{ planId: plan.id }}
        className="group flex min-w-0 flex-1 items-center gap-4 py-4"
      >
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <span className="text-fg min-w-0 font-medium break-words sm:truncate">
            {plan.summary}
          </span>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <PlanReviewLabel plan={plan} />
            {unfinished ? <PlanStatusBadge status={plan.status} /> : null}
            <PlanActorBadge
              actor={plan.actor}
              agentNames={agentNames}
              personName={plan.actorName}
            />
          </div>
        </div>
        <span className="text-fg-muted shrink-0 text-right font-mono text-sm tabular-nums">
          {formatPlanCost(plan.cost)}
        </span>
        <ChevronRight
          aria-hidden
          className="text-fg-subtle group-hover:text-fg size-4 shrink-0 transition-colors"
        />
      </Link>
      {plan.review ? null : <ExpiredButton size="sm" />}
    </div>
  );
}
