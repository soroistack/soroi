import type { TRPCError } from "@trpc/server";
import type { Actor } from "~/features/operations/operations";
import type {
  Refusal,
  RefusalReason,
} from "~/features/operations/server/service";
import {
  planIdInput,
  planOperationInput,
} from "~/features/operations/operations";
import {
  approvePlan,
  executePlan,
  getPlan,
  listPendingPlans,
  rejectPlan,
  runOperation,
} from "~/features/operations/server/service";
import {
  createTRPCRouter,
  trpcError,
  workspaceProcedure,
} from "~/platform/trpc";

const ERROR_CODES: Record<RefusalReason, TRPCError["code"]> = {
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
  if (!result.ok) {
    throw trpcError(ERROR_CODES[result.reason], result.message);
  }
  return result;
}

function userActor(userId: string): Actor {
  return { type: "user", userId };
}

export const operationsRouter = createTRPCRouter({
  // Plans any registered operation for the signed-in user. Free, non-destructive plans execute at once.
  plan: workspaceProcedure
    .input(planOperationInput)
    .mutation(async ({ ctx, input }) => {
      const planned = unwrap(
        await runOperation(ctx.db, {
          workspace: ctx.workspace,
          actor: userActor(ctx.user.id),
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

  get: workspaceProcedure.input(planIdInput).query(async ({ ctx, input }) => {
    const plan = await getPlan(ctx.db, {
      planId: input.planId,
      workspaceId: ctx.workspace.id,
    });
    if (!plan) throw trpcError("NOT_FOUND", "Plan not found.");
    return plan;
  }),

  listPending: workspaceProcedure.query(({ ctx }) =>
    listPendingPlans(ctx.db, ctx.workspace.id),
  ),

  approve: workspaceProcedure
    .input(planIdInput)
    .mutation(async ({ ctx, input }) => {
      const result = unwrap(
        await approvePlan(ctx.db, {
          planId: input.planId,
          workspace: ctx.workspace,
          user: ctx.user,
        }),
      );
      return result.plan;
    }),

  reject: workspaceProcedure
    .input(planIdInput)
    .mutation(async ({ ctx, input }) => {
      const result = unwrap(
        await rejectPlan(ctx.db, {
          planId: input.planId,
          workspace: ctx.workspace,
          user: ctx.user,
        }),
      );
      return result.plan;
    }),

  execute: workspaceProcedure
    .input(planIdInput)
    .mutation(async ({ ctx, input }) => {
      const result = unwrap(
        await executePlan(ctx.db, {
          planId: input.planId,
          workspace: ctx.workspace,
          actor: userActor(ctx.user.id),
        }),
      );
      return { plan: result.plan, result: result.result };
    }),
});
