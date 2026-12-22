import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

function message(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

// Approves the plans, then runs them one at a time, in list order, like approving each plan
// on its own page. Rejects when the approval fails, so the confirm dialog stays open.
export function useBatchApprove() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const approveMany = useMutation(
    trpc.operations.approveMany.mutationOptions(),
  );
  const execute = useMutation(trpc.operations.execute.mutationOptions());

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: trpc.operations.pathKey() });

  return async function approveAndRun(planIds: string[]) {
    let results;
    try {
      results = await approveMany.mutateAsync({ planIds });
    } catch (error) {
      toast.error(message(error, "Approval failed. Try again."));
      await refresh();
      throw error;
    }
    const failed: string[] = results
      .filter((result) => !result.ok)
      .map((result) => result.message);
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
    const done = planIds.length - failed.length;
    if (failed.length === 0) {
      toast.success(`${plural(done, "plan")} approved and done.`);
    } else {
      toast.error(
        `${plural(done, "plan")} done, ${failed.length} not: ${failed.join(" ")}`,
      );
    }
    await refresh();
  };
}
