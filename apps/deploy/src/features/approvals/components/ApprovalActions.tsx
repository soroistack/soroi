import type { Plan } from "~/features/operations/operations";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { planCostText } from "~/features/approvals/approvals";
import { useT } from "~/features/i18n/use-t";
import { useFormat } from "~/features/i18n/use-t";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { ConfirmDialog } from "~/ui/ConfirmDialog";

function message(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export function ApprovalActions({ plan }: { plan: Plan }) {
  const format = useFormat();
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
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
      toast.success(t("approvals.actions.planApprovedAndDone"));
    } catch (error) {
      toast.error(message(error, t("approvals.actions.thePlanDidNot")));
    }
  }

  async function approveAndRun() {
    try {
      await approve.mutateAsync({ planId: plan.id });
    } catch (error) {
      toast.error(
        message(error, t("approvals.actions.approvalFailedTryAgain")),
      );
      await refresh();
      return;
    }
    await run();
    await refresh();
    await navigate({ to: "/approvals" });
  }

  async function rejectPlan() {
    try {
      await reject.mutateAsync({ planId: plan.id });
      toast.success(t("approvals.actions.planRejectedNothingChanged"));
    } catch (error) {
      toast.error(message(error, t("approvals.actions.rejectFailedTryAgain")));
    }
    await refresh();
  }

  if (plan.status === "approved") {
    return (
      <Button
        variant="primary"
        loading={execute.isPending}
        onClick={() => void run().then(refresh)}
      >
        {t("approvals.approvalActions.runApprovedPlan")}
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
        {t("approvals.approvalActions.reject")}
      </Button>
      <ConfirmDialog
        trigger={
          <Button
            variant={plan.destructive ? "danger" : "primary"}
            disabled={reject.isPending}
          >
            {t("approvals.approvalActions.approve")}
          </Button>
        }
        title={
          plan.destructive
            ? t("approvals.actions.approveADestructiveChange")
            : t("approvals.actions.approveThisChange")
        }
        description={t("approvals.approvalActions.soroiDeployRunsThe")}
        tone={plan.destructive ? "danger" : "primary"}
        confirmLabel={t("approvals.approvalActions.approveAndRun")}
        onConfirm={approveAndRun}
      >
        <div className="border-line bg-raised/50 rounded-control flex flex-col gap-2 border p-3 text-sm">
          <ul className="text-fg flex list-disc flex-col gap-1 pl-4">
            {plan.effects.map((effect) => (
              <li key={effect}>{effect}</li>
            ))}
          </ul>
          <p className="text-fg-muted">
            {t("approvals.approvalActions.cost")}
            <span className="text-fg font-mono tabular-nums">
              {planCostText(t, format, plan.cost)}
            </span>
          </p>
        </div>
      </ConfirmDialog>
    </div>
  );
}
