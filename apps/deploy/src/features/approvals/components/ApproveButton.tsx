import type { WaitingPlan } from "~/features/approvals/approvals";
import type { ButtonProps } from "~/ui/Button";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useIsPresent } from "motion/react";
import { toast } from "sonner";
import {
  backFromReauth,
  needsReauth,
  useResumeAfterReauth,
} from "~/features/accounts/use-resume-after-reauth";
import { formatPlanCost } from "~/features/approvals/approvals";
import {
  useApprovalRun,
  useRunningPlanIds,
} from "~/features/approvals/components/use-approval-run";
import { useEarlyClick } from "~/features/approvals/components/use-early-click";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { ConfirmDialog } from "~/ui/ConfirmDialog";

function message(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

interface ApproveButtonProps {
  plan: WaitingPlan;
  // Approves on the first click. Destructive plans always ask first.
  instant?: boolean;
  size?: ButtonProps["size"];
  disabled?: boolean;
  onDone?: () => void | Promise<void>;
}

// Approves the plan and runs it.
export function ApproveButton({
  plan,
  instant = false,
  size,
  disabled,
  onDone,
}: ApproveButtonProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const approve = useMutation(
    trpc.operations.approve.mutationOptions({ meta: { approval: true } }),
  );
  const execute = useMutation(trpc.operations.execute.mutationOptions());

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: trpc.operations.pathKey() });

  const { mutateAsync: start, data: approved } = useApprovalRun(async () => {
    try {
      await approve.mutateAsync({ planId: plan.id });
    } catch (error) {
      if (needsReauth(error)) await backFromReauth();
      else toast.error(message(error, "Approval failed. Try again."));
      await refresh();
      return false;
    }
    try {
      await execute.mutateAsync({ planId: plan.id });
      toast.success("Plan approved and done.");
    } catch (error) {
      if (needsReauth(error)) {
        await backFromReauth();
        await refresh();
        return false;
      }
      toast.error(message(error, "The plan did not run."));
    }
    if (!onDone) await refresh();
    return true;
  });
  async function approveAndRun() {
    if (!(await start([plan])) || !onDone) return;
    await onDone();
    await refresh();
  }
  const running = useRunningPlanIds().has(plan.id);
  const present = useIsPresent();
  const earlyClick = useEarlyClick();
  const loading = running || approved === true || !present;

  useResumeAfterReauth<{ planId: string }>(
    trpc.operations.approve.mutationKey(),
    () => void approveAndRun(),
    (input) => input.planId === plan.id && plan.status === "pending",
  );

  if (instant && !plan.destructive) {
    return (
      <Button
        {...earlyClick}
        variant="primary"
        size={size}
        disabled={disabled}
        loading={loading}
        className="min-w-26"
        aria-label={`Approve "${plan.summary}"`}
        onClick={() => void approveAndRun()}
      >
        Approve
      </Button>
    );
  }

  return (
    <ConfirmDialog
      trigger={
        <Button
          {...earlyClick}
          variant={plan.destructive ? "danger" : "primary"}
          size={size}
          disabled={disabled}
          loading={loading}
          className="min-w-26"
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
      onConfirm={() => void approveAndRun()}
    >
      {plan.paid ? (
        <p className="text-fg-muted text-sm">
          Cost:{" "}
          <span className="text-fg font-mono tabular-nums">
            {formatPlanCost(plan.cost)}
          </span>
        </p>
      ) : null}
      <details className="smooth-details text-sm">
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
  );
}
