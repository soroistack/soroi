import type { Plan } from "~/features/operations/operations";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { ApproveButton } from "~/features/approvals/components/ApproveButton";
import { PlanReviewLabel } from "~/features/approvals/components/PlanReviewLabel";
import { useRunningPlans } from "~/features/approvals/components/use-approval-run";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";

function message(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export function ApprovalActions({
  plan,
}: {
  plan: Plan & { reviewerName: string | null };
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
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
      toast.success("Plan rejected. Nothing changed.");
    } catch (error) {
      toast.error(message(error, "Reject failed. Try again."));
    }
    await refresh();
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
