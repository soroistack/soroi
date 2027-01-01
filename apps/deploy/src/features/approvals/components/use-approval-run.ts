import type { WaitingPlan } from "~/features/approvals/approvals";
import { useMutation, useMutationState } from "@tanstack/react-query";

const APPROVAL_RUN_KEY = ["approvals", "run"];

// Wraps approve, run and refresh in one mutation, so the plans count as running for all three.
export function useApprovalRun<T>(run: (plans: WaitingPlan[]) => Promise<T>) {
  return useMutation({ mutationKey: APPROVAL_RUN_KEY, mutationFn: run })
    .mutateAsync;
}

// The server drops a plan from the waiting list as soon as it is approved. These plans are
// approved in this tab and not finished yet.
export function useRunningPlans() {
  return useMutationState({
    filters: { mutationKey: APPROVAL_RUN_KEY, status: "pending" },
    select: (mutation) => mutation.state.variables as WaitingPlan[],
  }).flat();
}
