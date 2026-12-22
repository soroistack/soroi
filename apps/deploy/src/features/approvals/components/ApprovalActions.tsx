import type { Plan } from "~/features/operations/operations";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { useResumeAfterReauth } from "~/features/accounts/use-resume-after-reauth";
import { formatPlanCost } from "~/features/approvals/approvals";
import { memberAccess } from "~/features/workspaces/member-access";
import { canManageWorkspace } from "~/features/workspaces/workspaces";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { ConfirmDialog } from "~/ui/ConfirmDialog";

function message(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export function ApprovalActions({ plan }: { plan: Plan }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: me } = useSuspenseQuery(trpc.workspaces.me.queryOptions());
  const mayApprove =
    canManageWorkspace(me.current.role) ||
    memberAccess(plan.operation, plan) === "run";
  const own = plan.actor.type !== "system" && plan.actor.userId === me.userId;
  const approve = useMutation(trpc.operations.approve.mutationOptions());
  const execute = useMutation(trpc.operations.execute.mutationOptions());
  const reject = useMutation(trpc.operations.reject.mutationOptions());

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: trpc.operations.get.queryKey({ planId: plan.id }),
      }),
      queryClient.invalidateQueries({
        queryKey: trpc.operations.listPending.queryKey(),
      }),
    ]);
  }

  async function run() {
    try {
      await execute.mutateAsync({ planId: plan.id });
      toast.success("Plan approved and done.");
    } catch (error) {
      toast.error(message(error, "The plan did not run."));
    }
  }

  async function approveAndRun() {
    try {
      await approve.mutateAsync({ planId: plan.id });
    } catch (error) {
      toast.error(message(error, "Approval failed. Try again."));
      await refresh();
      return;
    }
    await run();
    await refresh();
    await navigate({ to: "/approvals" });
  }

  useResumeAfterReauth<{ planId: string }>(
    trpc.operations.approve.mutationKey(),
    () => void approveAndRun(),
    (input) => input.planId === plan.id && plan.status === "pending",
  );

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
    if (plan.status !== "pending" && plan.status !== "approved") return null;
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
  if (plan.status === "approved") {
    return (
      <Button
        variant="primary"
        loading={execute.isPending}
        onClick={() => void run().then(refresh)}
      >
        Run approved plan
      </Button>
    );
  }
  if (plan.status !== "pending") return null;

  return (
    <div className="flex flex-col-reverse gap-2 sm:flex-row">
      <Button
        variant="ghost"
        loading={reject.isPending}
        disabled={approve.isPending || execute.isPending}
        onClick={() => void rejectPlan()}
      >
        Reject
      </Button>
      <ConfirmDialog
        trigger={
          <Button
            variant={plan.destructive ? "danger" : "primary"}
            disabled={reject.isPending}
          >
            Approve
          </Button>
        }
        title={
          plan.destructive
            ? "Approve a destructive change?"
            : "Approve this change?"
        }
        description={plan.summary}
        tone={plan.destructive ? "danger" : "primary"}
        confirmLabel="Approve and run"
        onConfirm={approveAndRun}
      >
        {plan.paid ? (
          <p className="text-fg-muted text-sm">
            Cost:{" "}
            <span className="text-fg font-mono tabular-nums">
              {formatPlanCost(plan.cost)}
            </span>
          </p>
        ) : null}
        <details className="group text-sm">
          <summary className="text-fg-muted hover:text-fg cursor-pointer">
            Show details
          </summary>
          <ul className="text-fg-muted mt-2 flex list-disc flex-col gap-1 pl-4">
            {plan.effects.map((effect) => (
              <li key={effect}>{effect}</li>
            ))}
          </ul>
        </details>
      </ConfirmDialog>
    </div>
  );
}
