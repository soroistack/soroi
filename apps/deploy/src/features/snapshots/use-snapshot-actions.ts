import type { inferRouterInputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";

type PlanInput = inferRouterInputs<AppRouter>["snapshots"]["plan"];

// Plan, confirm and cancel for snapshot operations. Every change refreshes the snapshot list.
export function useSnapshotActions() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const plan = useMutation(trpc.snapshots.plan.mutationOptions());
  const confirm = useMutation(trpc.snapshots.confirm.mutationOptions());
  const reject = useMutation(trpc.operations.reject.mutationOptions());

  async function refresh() {
    await queryClient.invalidateQueries({
      queryKey: trpc.snapshots.list.queryKey(),
    });
  }

  return {
    // Free, non-destructive plans execute at once. Then plan.status is "executed".
    plan: async (input: PlanInput) => {
      const planned = await plan.mutateAsync(input);
      if (planned.plan.status === "executed") await refresh();
      return planned;
    },
    confirm: async (planId: string) => {
      const executed = await confirm.mutateAsync({ planId });
      await refresh();
      return executed;
    },
    // A cancelled plan is rejected, so it does not wait in the approvals list.
    cancel: (planId: string) => reject.mutate({ planId }),
    refresh,
    planning: plan.isPending,
    confirming: confirm.isPending,
  };
}
