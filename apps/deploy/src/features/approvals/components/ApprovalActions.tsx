import type { WaitingPlan } from "~/features/approvals/approvals";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { ApproveButton } from "~/features/approvals/components/ApproveButton";
import { PlanReviewLabel } from "~/features/approvals/components/PlanReviewLabel";
import { useRunningPlans } from "~/features/approvals/components/use-approval-run";
import { memberAccess } from "~/features/workspaces/member-access";
import { canManageWorkspace } from "~/features/workspaces/workspaces";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";

function message(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export function ApprovalActions({
  plan,
}: {
  plan: WaitingPlan & { reviewerName: string | null };
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: me } = useSuspenseQuery(trpc.workspaces.me.queryOptions());
  const mayApprove =
    canManageWorkspace(me.current.role) ||
    memberAccess(plan.operation, plan) === "run";
  const own = plan.actor.type !== "system" && plan.actor.userId === me.userId;
  const execute = useMutation(trpc.operations.execute.mutationOptions());
  const reject = useMutation(trpc.operations.reject.mutationOptions());

  const running = useRunningPlans().some((other) => other.id === plan.id);
  const rejecting = reject.isPending || reject.isSuccess;

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: trpc.operations.pathKey() });

  async function run() {
    try {
      await execute.mutateAsync({ planId: plan.id });
      toast.success("Plan approved and done.");
    } catch (error) {
      toast.error(message(error, "The plan did not run."));
    }
    await refresh();
  }

  async function rejectPlan() {
    try {
      await reject.mutateAsync({ planId: plan.id });
      toast.success(
        mayApprove
          ? "Plan rejected. Nothing changed."
          : "Request withdrawn. Nothing changed.",
      );
    } catch (error) {
      toast.error(message(error, "Reject failed. Try again."));
    }
    await refresh();
  }

  if (!mayApprove) {
    if (plan.status !== "pending" && plan.status !== "approved") {
      return <PlanReviewLabel plan={plan} className="text-sm" />;
    }
    return (
      <div className="flex flex-col gap-2 sm:items-end">
        <p className="text-fg-muted text-sm">
          {plan.status === "pending"
            ? "Waits for an owner or admin. Send them the link to this page."
            : "Approved. An owner or admin can run it."}
        </p>
        {own ? (
          <Button
            variant="ghost"
            loading={reject.isPending}
            onClick={() => void rejectPlan()}
          >
            Withdraw request
          </Button>
        ) : null}
      </div>
    );
  }
  if (plan.status !== "pending" && !running) {
    return (
      <>
        <PlanReviewLabel plan={plan} className="text-sm" />
        {plan.status === "approved" ? (
          <Button
            variant="primary"
            loading={execute.isPending}
            onClick={() => void run()}
          >
            Run approved plan
          </Button>
        ) : null}
      </>
    );
  }

  return (
    <div className="flex flex-col-reverse gap-2 sm:flex-row">
      <Button
        variant="ghost"
        loading={rejecting}
        onClick={() => void rejectPlan()}
      >
        Reject
      </Button>
      <ApproveButton
        plan={plan}
        disabled={rejecting}
        onDone={() => navigate({ to: "/approvals" })}
      />
    </div>
  );
}
