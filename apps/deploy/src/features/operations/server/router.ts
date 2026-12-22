import type { Actor, Plan } from "~/features/operations/operations";
import type { BatchOutcome } from "~/features/operations/server/service";
import { tracked } from "@trpc/server";
import { z } from "zod/v4";
import { getUsers } from "~/features/accounts/server/service";
import { assertRecentSignIn } from "~/features/accounts/server/step-up";
import {
  MAX_BATCH_PLANS,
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
  decidePlans,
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

// Adds the name of the person who asked, so an approver knows who waits.
async function actorNamer(plans: Plan[]) {
  const people = await getUsers(
    plans.flatMap(({ actor }) => (actor.type === "user" ? [actor.userId] : [])),
  );
  return <T extends Plan>(plan: T) => ({
    ...plan,
    actorName:
      plan.actor.type === "user"
        ? (people.get(plan.actor.userId)?.name ?? null)
        : null,
  });
}

const planIdsInput = z.object({
  planIds: z.array(z.uuid()).min(1).max(MAX_BATCH_PLANS),
});

function batchResult(outcome: BatchOutcome) {
  return outcome.ok
    ? { planId: outcome.planId, ok: true as const, plan: outcome.plan }
    : {
        planId: outcome.planId,
        ok: false as const,
        message: outcome.message,
      };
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
    const named = await actorNamer([plan]);
    return named(plan);
  }),

  listPending: workspaceProcedure.query(async ({ ctx }) => {
    const plans = await listPendingPlans(ctx.db, ctx.workspace.id);
    return plans.map(await actorNamer(plans));
  }),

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

  // Several plans with one confirmation, from the Approvals page. The client then runs each
  // approved plan with `execute`. Like approve and reject, a browser session only: no MCP tool.
  approveMany: workspaceProcedure
    .input(planIdsInput)
    .mutation(async ({ ctx, input }) => {
      const decided = unwrapRefusal(
        await decidePlans(ctx.db, {
          decision: "approve",
          planIds: input.planIds,
          workspace: ctx.workspace,
          user: ctx.user,
        }),
      );
      return decided.results.map(batchResult);
    }),

  rejectMany: workspaceProcedure
    .input(planIdsInput)
    .mutation(async ({ ctx, input }) => {
      const decided = unwrapRefusal(
        await decidePlans(ctx.db, {
          decision: "reject",
          planIds: input.planIds,
          workspace: ctx.workspace,
          user: ctx.user,
        }),
      );
      return decided.results.map(batchResult);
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
      // The approval used up the Account check, but a destructive plan may still run within its 15 minutes.
      if (found?.destructive && ctx.workspace.approvalLevel === "all_2fa") {
        assertRecentSignIn(ctx.session.session);
      }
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
