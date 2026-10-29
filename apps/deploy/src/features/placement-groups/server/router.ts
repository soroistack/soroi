import type { TRPCError } from "@trpc/server";
import type {
  Refusal,
  RefusalReason,
} from "~/features/operations/server/service";
import { planIdInput } from "~/features/operations/operations";
import {
  approvePlan,
  executePlan,
  getPlan,
  runOperation,
} from "~/features/operations/server/service";
import {
  PLACEMENT_GROUP_OPERATIONS,
  planPlacementGroupInput,
} from "~/features/placement-groups/placement-groups";
import { listPlacementGroups } from "~/features/placement-groups/server/service";
import { activeWorkspaceProcedure } from "~/features/workspaces/server/active-workspace-procedure";
import {
  createTRPCRouter,
  trpcError,
  workspaceProcedure,
} from "~/platform/trpc";

const REFUSAL_CODES: Record<RefusalReason, TRPCError["code"]> = {
  unknown_operation: "BAD_REQUEST",
  invalid_input: "BAD_REQUEST",
  workspace_suspended: "FORBIDDEN",
  forbidden: "FORBIDDEN",
  not_found: "NOT_FOUND",
  not_pending: "CONFLICT",
  not_approved: "CONFLICT",
  expired: "PRECONDITION_FAILED",
  input_mismatch: "CONFLICT",
  blocked: "PRECONDITION_FAILED",
  failed: "UNPROCESSABLE_CONTENT",
};

function unwrap<T extends { ok: true }>(result: T | Refusal) {
  if (!result.ok) throw trpcError(REFUSAL_CODES[result.reason], result.message);
  return result;
}

const OPERATIONS: readonly string[] = PLACEMENT_GROUP_OPERATIONS;

export const placementGroupsRouter = createTRPCRouter({
  list: workspaceProcedure.query(({ ctx }) =>
    listPlacementGroups(ctx.db, ctx.workspace.id),
  ),

  // Plans the change. Free, non-destructive plans run at once. Others come back
  // pending, and the UI shows plan.effects in a ConfirmDialog before `confirm`.
  plan: activeWorkspaceProcedure
    .input(planPlacementGroupInput)
    .mutation(async ({ ctx, input }) => {
      const planned = unwrap(
        await runOperation(ctx.db, {
          workspace: ctx.workspace,
          actor: { type: "user", userId: ctx.user.id },
          operation: input.operation,
          input: input.input,
        }),
      );
      if (!("execution" in planned)) {
        return { plan: planned.plan, decision: planned.decision, result: null };
      }
      const executed = unwrap(planned.execution);
      return {
        plan: executed.plan,
        decision: planned.decision,
        result: executed.result,
      };
    }),

  // The person confirmed the dialog for a plan they made. Approves it and executes it.
  confirm: activeWorkspaceProcedure
    .input(planIdInput)
    .mutation(async ({ ctx, input }) => {
      const plan = await getPlan(ctx.db, {
        planId: input.planId,
        workspaceId: ctx.workspace.id,
      });
      if (
        !plan ||
        !OPERATIONS.includes(plan.operation) ||
        plan.actor.type !== "user" ||
        plan.actor.userId !== ctx.user.id
      ) {
        throw trpcError("NOT_FOUND", "Plan not found.");
      }
      if (plan.status === "pending") {
        unwrap(
          await approvePlan(ctx.db, {
            planId: plan.id,
            workspace: ctx.workspace,
            user: ctx.user,
          }),
        );
      }
      const executed = unwrap(
        await executePlan(ctx.db, {
          planId: plan.id,
          workspace: ctx.workspace,
          actor: { type: "user", userId: ctx.user.id },
        }),
      );
      return { plan: executed.plan, result: executed.result };
    }),
});
