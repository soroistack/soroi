import type { ApprovalDecision, Plan } from "~/features/operations/operations";
import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

export interface PlanResponse {
  plan: Plan;
  decision: ApprovalDecision;
  result: unknown;
}

function messageOf(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

// Plans a change. Free, safe plans run at once. Others wait in a confirm dialog, then the
// person approves and executes them. A cancelled plan is rejected, so it leaves the approvals list.
export function usePlannedChange<TInput>(options: {
  plan: (input: TInput) => Promise<PlanResponse>;
  onExecuted: (executed: {
    plan: Plan;
    result: unknown;
  }) => void | Promise<void>;
}) {
  const trpc = useTRPC();
  const approve = useMutation(trpc.operations.approve.mutationOptions());
  const execute = useMutation(trpc.operations.execute.mutationOptions());
  const reject = useMutation(trpc.operations.reject.mutationOptions());
  const [planned, setPlanned] = useState<Plan | null>(null);
  const [planning, setPlanning] = useState(false);
  const executed = useRef(false);

  // Resolves true when the change ran at once.
  async function start(input: TInput) {
    setPlanning(true);
    try {
      const response = await options.plan(input);
      if (response.plan.status === "executed") {
        await options.onExecuted({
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
      toast.error(messageOf(error, "Orbit could not plan this change."));
      return false;
    } finally {
      setPlanning(false);
    }
  }

  async function run() {
    if (!planned) return;
    try {
      await approve.mutateAsync({ planId: planned.id });
      const result = await execute.mutateAsync({ planId: planned.id });
      executed.current = true;
      await options.onExecuted({ plan: result.plan, result: result.result });
    } catch (error) {
      toast.error(messageOf(error, "The change failed. Try again."));
      throw error;
    }
  }

  function close() {
    if (planned && !executed.current) reject.mutate({ planId: planned.id });
    setPlanned(null);
  }

  return { planned, planning, start, run, close };
}
