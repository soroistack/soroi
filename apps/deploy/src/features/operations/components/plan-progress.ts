import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

// One event of operations.watchPlan: the plan status, its Hetzner actions and its bundle steps.
export type PlanProgress =
  inferRouterOutputs<AppRouter>["operations"]["watchPlan"] extends AsyncIterable<
    infer Event
  >
    ? Event extends { data: infer Data }
      ? Data
      : never
    : never;

export type PlanStepProgress = PlanProgress["steps"][number];

export const FINAL_PLAN_STATUSES = new Set([
  "executed",
  "failed",
  "rejected",
  "expired",
]);

export function isProgressSettled(progress: PlanProgress) {
  return (
    FINAL_PLAN_STATUSES.has(progress.status) &&
    progress.actions.every((action) => action.status !== "running")
  );
}

// "create_server" becomes "Create server".
export function commandLabel(command: string) {
  const words = command.replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}
