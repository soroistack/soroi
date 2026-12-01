import type { Actor } from "~/features/operations/operations";
import { tracked } from "@trpc/server";
import { z } from "zod/v4";
import { assertRecentSignIn } from "~/features/accounts/server/step-up";
import {
  planIdInput,
  planOperationInput,
} from "~/features/operations/operations";
import { unwrapRefusal } from "~/features/operations/server/plan-procedures";
import {
  progressEventId,
  readPlanProgress,
  watchPlanProgress,
} from "~/features/operations/server/plan-watch";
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

function userActor(userId: string): Actor {
  return { type: "user", userId };
}

export const operationsRouter = createTRPCRouter({
  // Plans any registered operation for the signed-in user. Free, non-destructive plans execute at once.
  plan: workspaceProcedure
    .input(planOperationInput)
    .mutation(async ({ ctx, input }) => {
      const planned = unwrapRefusal(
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
      const executed = unwrapRefusal(planned.execution);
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
      const result = unwrapRefusal(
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
      const result = unwrapRefusal(
        await rejectPlan(ctx.db, {
          planId: input.planId,
          workspace: ctx.workspace,
          user: ctx.user,
        }),
      );
      return result.plan;
    }),

  // Streams the plan status and its Hetzner actions over SSE until all of them finish.
  watchPlan: workspaceProcedure
    .input(planIdInput.extend({ lastEventId: z.string().nullish() }))
    .subscription(async function* ({ ctx, input, signal }) {
      const args = { planId: input.planId, workspaceId: ctx.workspace.id };
      if (!(await readPlanProgress(ctx.db, args))) {
        throw trpcError("NOT_FOUND", "Plan not found.");
      }
      for await (const progress of watchPlanProgress(ctx.db, {
        ...args,
        signal,
      })) {
        yield tracked(progressEventId(progress), progress);
      }
    }),

  execute: workspaceProcedure
    .input(planIdInput)
    .mutation(async ({ ctx, input }) => {
      const found = await getPlan(ctx.db, {
        planId: input.planId,
        workspaceId: ctx.workspace.id,
      });
      if (found?.destructive) assertRecentSignIn(ctx.session.session);
      const result = unwrapRefusal(
        await executePlan(ctx.db, {
          planId: input.planId,
          workspace: ctx.workspace,
          actor: userActor(ctx.user.id),
        }),
      );
      return { plan: result.plan, result: result.result };
    }),
});
