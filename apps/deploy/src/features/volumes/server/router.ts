import type { TRPCError } from "@trpc/server";
import type {
  Refusal,
  RefusalReason,
} from "~/features/operations/server/service";
import { z } from "zod/v4";
import { planIdInput } from "~/features/operations/operations";
import {
  approvePlan,
  executePlan,
  getPlan,
  runOperation,
} from "~/features/operations/server/service";
import {
  getVolume,
  listAttachTargets,
  listVolumes,
  quoteVolumePrice,
} from "~/features/volumes/server/service";
import {
  planVolumeInput,
  quoteVolumeInput,
  VOLUME_OPERATIONS,
} from "~/features/volumes/volumes";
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

const OPERATIONS: readonly string[] = VOLUME_OPERATIONS;

export const volumesRouter = createTRPCRouter({
  list: workspaceProcedure.query(({ ctx }) =>
    listVolumes(ctx.db, ctx.workspace.id),
  ),

  get: workspaceProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const volume = await getVolume(ctx.db, ctx.workspace.id, input.id);
      if (!volume) throw trpcError("NOT_FOUND", "Volume not found.");
      return volume;
    }),

  // Servers of the workspace that a volume can attach to.
  attachTargets: workspaceProcedure.query(({ ctx }) =>
    listAttachTargets(ctx.db, ctx.workspace.id),
  ),

  // Live price for the create dialog. Selling price without VAT.
  quote: workspaceProcedure
    .input(quoteVolumeInput)
    .query(({ input }) => quoteVolumePrice(input)),

  // Plans the change. Free, non-destructive plans run at once. Others come back
  // pending, and the UI shows plan.effects in a ConfirmDialog before `confirm`.
  plan: activeWorkspaceProcedure
    .input(planVolumeInput)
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
