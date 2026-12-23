import type { UseMutationOptions } from "@tanstack/react-query";
import type { ApprovalDecision, Plan } from "~/features/operations/operations";
import { useId, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { useResumeAfterReauth } from "~/features/accounts/use-resume-after-reauth";
import { useTRPC } from "~/platform/trpc-client";

export interface PlanResponse {
  plan: Plan;
  decision: ApprovalDecision;
  result: unknown;
}

export interface ExecutedPlan {
  plan: Plan;
  result: unknown;
}

// The `plan` and `confirm` procedures of a feature router, e.g. `trpc.servers`.
// Every router gets them from createPlanProcedures.
export interface PlanProcedures<
  TInput,
  TError,
  TPlanned extends PlanResponse,
  TExecuted extends ExecutedPlan,
> {
  plan: {
    mutationOptions: () => UseMutationOptions<TPlanned, TError, TInput>;
  };
  confirm: {
    mutationOptions: () => UseMutationOptions<
      TExecuted,
      TError,
      { planId: string }
    >;
  };
}

function messageOf(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

// Plans a change. Free, safe plans run at once. Others wait in PlanConfirmDialog until the
// person confirms. A cancelled plan is rejected, so it leaves the approvals list.
export function usePlannedChange<
  TInput,
  TError,
  TPlanned extends PlanResponse,
  TExecuted extends ExecutedPlan,
>(
  procedures: PlanProcedures<TInput, TError, TPlanned, TExecuted>,
  options: {
    onExecuted?: (executed: ExecutedPlan) => void | Promise<void>;
    // Runs right before confirm, e.g. to pay the invoice of a domain purchase (3-D Secure).
    // A rejection keeps the dialog open and nothing runs.
    beforeConfirm?: (plan: Plan) => Promise<void>;
  },
) {
  const trpc = useTRPC();
  const plan = useMutation(procedures.plan.mutationOptions());
  // Tells this hook apart from others with the same router, when the confirm comes back
  // from Account's /reauth.
  const owner = useId();
  const confirmOptions = procedures.confirm.mutationOptions();
  const confirm = useMutation({
    ...confirmOptions,
    meta: { ...confirmOptions.meta, reauthOwner: owner },
  });
  const reject = useMutation(trpc.operations.reject.mutationOptions());
  const [planned, setPlanned] = useState<Plan | null>(null);
  const [running, setRunning] = useState(false);
  const executed = useRef(false);

  // Resolves true when the change ran at once.
  async function start(input: TInput) {
    try {
      const response = await plan.mutateAsync(input);
      if (response.plan.status === "executed") {
        await options.onExecuted?.({
          plan: response.plan,
          result: response.result,
        });
        return true;
      }
      if (response.decision.outcome === "reject") {
        toast.error(response.decision.reason);
        return false;
      }
      executed.current = false;
      setPlanned(response.plan);
      return false;
    } catch (error) {
      toast.error(messageOf(error, "Soroi Deploy could not plan this change."));
      return false;
    }
  }

  // The plan still waits after /reauth, so the confirm runs without the dialog. A plan with
  // beforeConfirm (a payment) opens nothing and waits for the person, as before.
  useResumeAfterReauth<{ planId: string }>(
    confirmOptions.mutationKey,
    (input) => {
      if (options.beforeConfirm) return;
      setRunning(true);
      confirm
        .mutateAsync(input)
        .then((result) => options.onExecuted?.(result))
        .catch((error: unknown) =>
          toast.error(messageOf(error, "The change failed. Try again.")),
        )
        .finally(() => setRunning(false));
    },
    undefined,
    owner,
  );

  // Rejects when the change fails, so the dialog stays open.
  async function run() {
    if (!planned) return;
    setRunning(true);
    try {
      await options.beforeConfirm?.(planned);
      const result = await confirm.mutateAsync({ planId: planned.id });
      executed.current = true;
      await options.onExecuted?.(result);
    } catch (error) {
      toast.error(messageOf(error, "The change failed. Try again."));
      throw error;
    } finally {
      setRunning(false);
    }
  }

  function close() {
    if (planned && !executed.current) reject.mutate({ planId: planned.id });
    setPlanned(null);
  }

  return { planned, planning: plan.isPending, running, start, run, close };
}

// What PlanConfirmDialog needs from the hook.
export type PlannedChange = Pick<
  ReturnType<typeof usePlannedChange>,
  "planned" | "running" | "run" | "close"
>;
