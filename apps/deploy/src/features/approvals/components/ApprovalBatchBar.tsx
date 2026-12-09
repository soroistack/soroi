import type { Plan } from "~/features/operations/operations";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  formatPlanCost,
  splitForBatchApprove,
} from "~/features/approvals/approvals";
import { useT } from "~/features/i18n/use-t";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { ConfirmDialog } from "~/ui/ConfirmDialog";

function message(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

// Approve or reject the selected plans with one confirmation. Approve leaves destructive plans
// out: each of those is read and approved on its own page.
export function ApprovalBatchBar({
  plans,
  onDone,
}: {
  plans: Plan[];
  onDone: () => void;
}) {
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const approveMany = useMutation(
    trpc.operations.approveMany.mutationOptions(),
  );
  const rejectMany = useMutation(trpc.operations.rejectMany.mutationOptions());
  const execute = useMutation(trpc.operations.execute.mutationOptions());
  const { approvable, destructive } = splitForBatchApprove(plans);
  const total = {
    monthlyCents: approvable.reduce((sum, p) => sum + p.cost.monthlyCents, 0),
    oneOffCents: approvable.reduce(
      (sum, p) => sum + (p.cost.oneOffCents ?? 0),
      0,
    ),
  };

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: trpc.operations.pathKey() });

  async function approveAndRun() {
    let results;
    try {
      results = await approveMany.mutateAsync({
        planIds: approvable.map((plan) => plan.id),
      });
    } catch (error) {
      toast.error(message(error, "Approval failed. Try again."));
      await refresh();
      throw error;
    }
    const failed: string[] = results
      .filter((result) => !result.ok)
      .map((result) => result.message);
    // One at a time, in list order, like approving each plan on its own page.
    for (const result of results) {
      if (!result.ok) continue;
      try {
        await execute.mutateAsync({ planId: result.planId });
      } catch (error) {
        failed.push(
          `${result.plan.summary}: ${message(error, "did not run.")}`,
        );
      }
    }
    const done = approvable.length - failed.length;
    if (failed.length === 0) {
      toast.success(`${plural(done, "plan")} approved and done.`);
    } else {
      toast.error(
        `${plural(done, "plan")} done, ${failed.length} not: ${failed.join(" ")}`,
      );
    }
    onDone();
    await refresh();
  }

  async function rejectAll() {
    try {
      const results = await rejectMany.mutateAsync({
        planIds: plans.map((plan) => plan.id),
      });
      const failed = results.filter((result) => !result.ok);
      if (failed.length === 0) {
        toast.success(`${plural(results.length, "plan")} rejected.`);
      } else {
        toast.error(failed.map((result) => result.message).join(" "));
      }
      onDone();
    } catch (error) {
      toast.error(message(error, "Reject failed. Try again."));
    }
    await refresh();
  }

  return (
    <div className="border-line bg-raised/60 flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:px-5">
      <span className="text-fg text-sm">
        {t("approvals.approvalBatchBar.selected", {
          plural: plural(plans.length, "plan"),
        })}
        {destructive.length > 0 ? (
          <span className="text-fg-muted">
            {t("approvals.approvalBatchBar.destructivePlansAreApproved")}
          </span>
        ) : null}
      </span>
      <div className="flex gap-2">
        <ConfirmDialog
          trigger={
            <Button variant="ghost">
              {t("approvals.approvalBatchBar.reject", { count: plans.length })}
            </Button>
          }
          title={`Reject ${plural(plans.length, "plan")}?`}
          description={t("approvals.approvalBatchBar.nothingInThemRuns")}
          confirmLabel={`Reject ${plans.length}`}
          tone="danger"
          size="md"
          onConfirm={rejectAll}
        >
          <ul className="text-fg flex max-h-64 list-disc flex-col gap-1 overflow-auto pl-4 text-sm">
            {plans.map((plan) => (
              <li key={plan.id}>{plan.summary}</li>
            ))}
          </ul>
        </ConfirmDialog>
        <ConfirmDialog
          trigger={
            <Button variant="primary" disabled={approvable.length === 0}>
              {t("approvals.approvalBatchBar.approve", {
                count: approvable.length,
              })}
            </Button>
          }
          title={`Approve ${plural(approvable.length, "change")}?`}
          description={t("approvals.approvalBatchBar.soroiDeployApprovesAll")}
          confirmLabel={`Approve and run ${approvable.length}`}
          size="lg"
          onConfirm={approveAndRun}
        >
          <ol className="flex max-h-96 flex-col gap-3 overflow-auto text-sm">
            {approvable.map((plan) => (
              <li
                key={plan.id}
                className="border-line bg-raised/50 rounded-control flex flex-col gap-1.5 border p-3"
              >
                <div className="flex justify-between gap-3">
                  <span className="text-fg font-medium">{plan.summary}</span>
                  <span className="text-fg-muted shrink-0 font-mono tabular-nums">
                    {formatPlanCost(plan.cost)}
                  </span>
                </div>
                <ul className="text-fg-muted flex list-disc flex-col gap-1 pl-4">
                  {plan.effects.map((effect) => (
                    <li key={effect}>{effect}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
          <p className="text-fg-muted text-sm">
            {t("approvals.approvalBatchBar.total")}
            <span className="text-fg font-mono tabular-nums">
              {formatPlanCost(total)}
            </span>
          </p>
          {destructive.length > 0 ? (
            <Alert tone="info">
              {t("approvals.approvalBatchBar.leftOutOpenEach", {
                plural: plural(destructive.length, "destructive plan"),
                join: destructive.map((plan) => plan.summary).join("; "),
              })}
            </Alert>
          ) : null}
        </ConfirmDialog>
      </div>
    </div>
  );
}
