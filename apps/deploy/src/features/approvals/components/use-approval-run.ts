import type { WaitingPlan } from "~/features/approvals/approvals";
import { useEffect } from "react";
import {
  useMutation,
  useMutationState,
  useQueryClient,
} from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";

const APPROVAL_RUN_KEY = ["approvals", "run"];

// Wraps approve, run and refresh in one mutation, so the plans count as running for all three.
export function useApprovalRun<T>(run: (plans: WaitingPlan[]) => Promise<T>) {
  return useMutation({ mutationKey: APPROVAL_RUN_KEY, mutationFn: run });
}

// The server drops a plan from the waiting list as soon as it is approved. These plans are
// approved in this tab and not finished yet.
export function useRunningPlans() {
  return useMutationState({
    filters: { mutationKey: APPROVAL_RUN_KEY, status: "pending" },
    select: (mutation) => mutation.state.variables as WaitingPlan[],
  }).flat();
}

function useApproving() {
  return useSearch({ strict: false, select: (search) => search.approving });
}

// Running plans, and plans whose approval goes on after Account's check as soon as the page is
// ready (approvingHref). The server renders both the same.
export function useRunningPlanIds(): ReadonlySet<string> {
  const running = useRunningPlans();
  const approving = useApproving()?.split(",") ?? [];
  return new Set([...running.map((plan) => plan.id), ...approving]);
}

// Takes the plans out of the address when their run ends, or when nothing goes on, e.g. after a
// reload. Call it after the hooks that resume an approval: their effects must run first.
export function useClearApproving(leaving = false) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const approving = useApproving();
  const running = useRunningPlans().length > 0;
  // effect: only the browser knows if an approval goes on, and it starts in an effect too.
  useEffect(() => {
    if (!approving || leaving) return;
    if (queryClient.isMutating({ mutationKey: APPROVAL_RUN_KEY }) > 0) return;
    void navigate({ to: ".", search: {}, replace: true, resetScroll: false });
  }, [approving, leaving, running, queryClient, navigate]);
}
