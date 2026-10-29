import type { TRPCError } from "@trpc/server";
import type {
  Refusal,
  RefusalReason,
} from "~/features/operations/server/service";
import { z } from "zod/v4";
import { planNetworkInput } from "~/features/networks/networks";
import {
  getNetworkDetail,
  listNetworks,
} from "~/features/networks/server/service";
import { runOperation } from "~/features/operations/server/service";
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

export const networksRouter = createTRPCRouter({
  list: workspaceProcedure.query(({ ctx }) =>
    listNetworks(ctx.db, ctx.workspace.id),
  ),

  get: workspaceProcedure
    .input(z.object({ networkId: z.string() }))
    .query(async ({ ctx, input }) => {
      const network = await getNetworkDetail(
        ctx.db,
        ctx.workspace.id,
        input.networkId,
      );
      if (!network) throw trpcError("NOT_FOUND", "Network not found.");
      return network;
    }),

  // Plans the change. Free, non-destructive plans run at once. Others come back pending, and
  // the UI shows plan.effects in a confirm dialog, then approves and executes the plan.
  plan: activeWorkspaceProcedure
    .input(planNetworkInput)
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
});
