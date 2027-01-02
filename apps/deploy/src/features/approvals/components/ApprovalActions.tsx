import type { WaitingPlan } from "~/features/approvals/approvals";
import { useState } from "react";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  backFromReauth,
  needsReauth,
} from "~/features/accounts/use-resume-after-reauth";
import { approvalPath } from "~/features/approvals/approvals";
import { ApproveButton } from "~/features/approvals/components/ApproveButton";
import { ExpiredButton } from "~/features/approvals/components/ExpiredButton";
import {
  useClearApproving,
  useRunningPlanIds,
  useRunningPlans,
} from "~/features/approvals/components/use-approval-run";
import { usePlanExpired } from "~/features/approvals/components/use-plan-expired";
import { memberAccess } from "~/features/workspaces/member-access";
import { canManageWorkspace } from "~/features/workspaces/workspaces";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";

function message(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export function ApprovalActions({ plan }: { plan: WaitingPlan }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  const { data: me } = useSuspenseQuery(trpc.workspaces.me.queryOptions());
  const mayApprove =
    canManageWorkspace(me.current.role) ||
    memberAccess(plan.operation, plan) === "run";
  const own = plan.actor.type !== "system" && plan.actor.userId === me.userId;
  const execute = useMutation(trpc.operations.execute.mutationOptions());
  const reject = useMutation(trpc.operations.reject.mutationOptions());

  const returning = useRunningPlanIds().has(plan.id);
  const running =
    useRunningPlans().some((other) => other.id === plan.id) ||
    (returning && plan.status === "pending") ||
    leaving;
  const expired = usePlanExpired(plan);
  useClearApproving(leaving);
  const rejecting = reject.isPending || reject.isSuccess;

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: trpc.operations.pathKey() });

  async function run() {
    try {
      await execute.mutateAsync({ planId: plan.id });
      toast.success("Plan approved and done.");
    } catch (error) {
      if (needsReauth(error)) await backFromReauth();
      else toast.error(message(error, "The plan did not run."));
    }
    await refresh();
  }

  async function backToList() {
    setLeaving(true);
    if (router.state.location.pathname === approvalPath(plan.id)) {
      await router.navigate({ to: "/approvals" });
    }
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

  if (expired && !running) return <ExpiredButton />;
  if (!mayApprove) {
    if (plan.status !== "pending" && plan.status !== "approved") return null;
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="text-fg-muted">
          {plan.status === "pending"
            ? "Waits for an owner or admin. Send them this link."
            : "An owner or admin can run it."}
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
    return plan.status === "approved" ? (
      <Button
        variant="primary"
        loading={execute.isPending}
        onClick={() => void run()}
      >
        Run approved plan
      </Button>
    ) : null;
  }

  return (
    <div className="flex gap-2">
      <Button
        variant="ghost"
        loading={rejecting}
        disabled={running}
        onClick={() => void rejectPlan()}
      >
        Reject
      </Button>
      <ApproveButton plan={plan} disabled={rejecting} onDone={backToList} />
    </div>
  );
}
