import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import {
  formatCents,
  formatPlanCost,
  formatUtc,
} from "~/features/approvals/approvals";
import { ApprovalActions } from "~/features/approvals/components/ApprovalActions";
import { ExpiryCountdown } from "~/features/approvals/components/ExpiryCountdown";
import { PlanActorBadge } from "~/features/approvals/components/PlanActorBadge";
import { PlanReviewLabel } from "~/features/approvals/components/PlanReviewLabel";
import { PlanStatusBadge } from "~/features/approvals/components/PlanStatusBadge";
import { usePlanExpired } from "~/features/approvals/components/use-plan-expired";
import { ActionProgress } from "~/features/operations/components/ActionProgress";
import { PlanEffects } from "~/features/operations/components/PlanEffects";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Badge } from "~/ui/Badge";
import { Card } from "~/ui/Card";
import { PageHeader } from "~/ui/PageHeader";

export function ApprovalDetail({ planId }: { planId: string }) {
  const trpc = useTRPC();
  const { data: plan } = useSuspenseQuery(
    trpc.operations.get.queryOptions({ planId }),
  );
  const { data: agentNames } = useSuspenseQuery(
    trpc.mcp.agentNames.queryOptions(),
  );
  const open = plan.status === "pending" || plan.status === "approved";
  const expired = usePlanExpired(plan);
  const started =
    plan.status === "executing" ||
    plan.status === "executed" ||
    plan.status === "failed";

  return (
    <div className="flex flex-col gap-8">
      <Link
        to="/approvals"
        className="text-fg-muted hover:text-fg inline-flex items-center gap-1.5 self-start text-sm"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Approvals
      </Link>
      <PageHeader
        title={plan.summary}
        meta={`${plan.id} · Planned ${formatUtc(plan.createdAt)}`}
      />
      <div className="flex flex-col gap-3 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <PlanActorBadge
            actor={plan.actor}
            agentNames={agentNames}
            personName={plan.actorName}
          />
          {plan.destructive ? <Badge tone="danger">Destructive</Badge> : null}
          {plan.paid ? <Badge tone="flare">Paid</Badge> : null}
        </div>
        <div className="flex min-h-11 items-center justify-between gap-4 sm:min-h-10">
          <div className="flex flex-col gap-x-3 sm:flex-row sm:items-center">
            {expired ? null : plan.status === "pending" ? (
              <PlanStatusBadge status={plan.status} />
            ) : (
              <PlanReviewLabel plan={plan} />
            )}
            {open ? (
              <span className="text-fg-muted">
                <ExpiryCountdown expiresAt={plan.expiresAt} />
              </span>
            ) : plan.review?.approved ? (
              <PlanStatusBadge status={plan.status} />
            ) : null}
          </div>
          <ApprovalActions plan={plan} />
        </div>
      </div>
      {plan.error ? <Alert>{plan.error}</Alert> : null}
      <Card brackets title="What happens">
        {plan.steps ? (
          <PlanEffects plan={plan} />
        ) : (
          <ul className="flex flex-col gap-2">
            {plan.effects.map((effect) => (
              <li
                key={effect}
                className="border-line bg-raised/40 rounded-control text-fg border px-3 py-2.5 text-sm"
              >
                {effect}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title={plan.cost.oneOffCents ? "Cost" : "Monthly cost"}>
        {plan.cost.lines.length > 0 ? (
          <dl className="flex flex-col gap-2 text-sm">
            {plan.cost.lines.map((line) => (
              <div key={line.label} className="flex justify-between gap-4">
                <dt className="text-fg-muted">{line.label}</dt>
                <dd className="text-fg font-mono tabular-nums">
                  {line.oneOffCents
                    ? formatPlanCost(line)
                    : formatCents(line.monthlyCents)}
                </dd>
              </div>
            ))}
            <div className="border-line flex justify-between gap-4 border-t pt-2">
              <dt className="text-fg font-medium">Total</dt>
              <dd className="text-fg font-mono font-medium tabular-nums">
                {formatPlanCost(plan.cost)}
              </dd>
            </div>
          </dl>
        ) : (
          <p className="text-fg-muted text-sm">This change is free.</p>
        )}
        {!plan.checks.quota.ok ? (
          <Alert>{plan.checks.quota.reason}</Alert>
        ) : null}
        {!plan.checks.spendCap.ok ? (
          <Alert>{plan.checks.spendCap.reason}</Alert>
        ) : null}
      </Card>
      {plan.steps && started ? (
        <Card title="Steps">
          <ActionProgress planId={plan.id} />
        </Card>
      ) : null}
    </div>
  );
}
