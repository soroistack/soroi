import type { PlannedChange } from "~/features/servers/server-outputs";
import type { PlanServerInput } from "~/features/servers/servers";
import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

function messageOf(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

// Plans a server change, holds it for the confirm dialog, then confirms or rejects it.
// A cancelled plan is rejected, so it does not wait in the approvals list.
export function useServerPlan(options: {
  onExecuted: (executed: { planId: string; result: unknown }) => void;
}) {
  const trpc = useTRPC();
  const plan = useMutation(trpc.servers.plan.mutationOptions());
  const confirm = useMutation(trpc.servers.confirm.mutationOptions());
  const reject = useMutation(trpc.operations.reject.mutationOptions());
  const [planned, setPlanned] = useState<PlannedChange | null>(null);
  const executed = useRef(false);

  async function start(input: PlanServerInput) {
    try {
      const result = await plan.mutateAsync(input);
      if (result.plan.status === "executed") {
        options.onExecuted({ planId: result.plan.id, result: result.result });
        return;
      }
      if (result.decision.outcome === "reject") {
        toast.error(result.decision.reason);
        return;
      }
      executed.current = false;
      setPlanned(result.plan);
    } catch (error) {
      toast.error(messageOf(error, "Orbit could not plan this change."));
    }
  }

  async function run() {
    if (!planned) return;
    try {
      const result = await confirm.mutateAsync({ planId: planned.id });
      executed.current = true;
      options.onExecuted({ planId: planned.id, result: result.result });
    } catch (error) {
      toast.error(messageOf(error, "The change failed. Try again."));
      throw error;
    }
  }

  function close() {
    if (planned && !executed.current) reject.mutate({ planId: planned.id });
    setPlanned(null);
  }

  return { planned, planning: plan.isPending, start, run, close };
}
