import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { formatPlanCost } from "~/features/approvals/approvals";
import { ApprovalActions } from "~/features/approvals/components/ApprovalActions";
import { ExpiryCountdown } from "~/features/approvals/components/ExpiryCountdown";
import { PlanActorBadge } from "~/features/approvals/components/PlanActorBadge";
import { PlanStatusBadge } from "~/features/approvals/components/PlanStatusBadge";
import { ActionProgress } from "~/features/operations/components/ActionProgress";
import { PlanEffects } from "~/features/operations/components/PlanEffects";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Badge } from "~/ui/Badge";
import { Skeleton } from "~/ui/Skeleton";

const NO_AGENT_NAMES: Record<string, string> = {};

// The plan the assistant made, with the person's Approve and Reject buttons. The model never approves.
export function AssistantApprovalCard({ planId }: { planId: string }) {
  const trpc = useTRPC();
  // client-query: the plan arrives inside a streamed reply, so it is client-only live data.
  // The skeleton keeps the card's size until it loads.
  const { data: plan, isError } = useQuery(
    trpc.operations.get.queryOptions({ planId }),
  );

  if (isError) {
    return <Alert>This plan could not be loaded.</Alert>;
  }
  if (!plan) {
    return <Skeleton className="rounded-control h-36 w-full" />;
  }
  const open = plan.status === "pending" || plan.status === "approved";
  const started =
    plan.status === "executing" ||
    plan.status === "executed" ||
    plan.status === "failed";

  return (
    <section
      aria-label={`Plan: ${plan.summary}`}
      className="rounded-control border-plasma/35 bg-raised/50 flex flex-col gap-3 border p-4 shadow-[inset_3px_0_0_var(--color-plasma)]"
    >
      <div className="flex flex-wrap items-center gap-2">
        <PlanStatusBadge status={plan.status} />
        <PlanActorBadge actor={plan.actor} agentNames={NO_AGENT_NAMES} />
        {plan.destructive ? <Badge tone="danger">Destructive</Badge> : null}
        {plan.paid ? <Badge tone="flare">Paid</Badge> : null}
      </div>
      <h4 className="text-fg text-sm font-medium">{plan.summary}</h4>
      {plan.steps && started ? (
        <ActionProgress planId={plan.id} />
      ) : plan.steps ? (
        <PlanEffects plan={plan} />
      ) : (
        <ul className="text-fg flex list-disc flex-col gap-1 pl-4 text-sm">
          {plan.effects.map((effect) => (
            <li key={effect}>{effect}</li>
          ))}
        </ul>
      )}
      <p className="text-fg-muted text-sm">
        Cost:{" "}
        <span className="text-fg font-mono tabular-nums">
          {formatPlanCost(plan.cost)}
        </span>{" "}
        excl. VAT
      </p>
      {plan.error ? <Alert>{plan.error}</Alert> : null}
      {open ? (
        <p className="text-fg-subtle text-xs">
          <ExpiryCountdown expiresAt={plan.expiresAt} />
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/approvals/$planId"
          params={{ planId: plan.id }}
          className="text-fg-muted hover:text-fg text-xs underline-offset-2 hover:underline"
        >
          Open full plan
        </Link>
        <ApprovalActions plan={plan} />
      </div>
      {open ? null : (
        <p className="text-fg-subtle text-xs">
          The assistant hears about this on your next message.
        </p>
      )}
    </section>
  );
}
