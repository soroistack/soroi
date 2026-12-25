import type { Plan } from "~/features/operations/operations";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { ApproveButton } from "~/features/approvals/components/ApproveButton";
import { PlanReviewLabel } from "~/features/approvals/components/PlanReviewLabel";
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

  if (plan.status !== "pending") {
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
        loading={reject.isPending}
        onClick={() => void rejectPlan()}
      >
        Reject
      </Button>
      <ApproveButton
        plan={plan}
        disabled={reject.isPending}
        onDone={() => navigate({ to: "/approvals" })}
      />
    </div>
  );
}
