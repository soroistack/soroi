import type { TRPCError } from "@trpc/server";
import type {
  Refusal,
  RefusalReason,
} from "~/features/operations/server/service";
import { z } from "zod/v4";
import { planFirewallInput } from "~/features/firewalls/firewalls";
import {
  getFirewallDetail,
  listFirewalls,
} from "~/features/firewalls/server/service";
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

export const firewallsRouter = createTRPCRouter({
  list: workspaceProcedure.query(({ ctx }) =>
    listFirewalls(ctx.db, ctx.workspace.id),
  ),

  get: workspaceProcedure
    .input(z.object({ firewallId: z.string() }))
    .query(async ({ ctx, input }) => {
      const firewall = await getFirewallDetail(
        ctx.db,
        ctx.workspace.id,
        input.firewallId,
      );
      if (!firewall) throw trpcError("NOT_FOUND", "Firewall not found.");
      return firewall;
    }),

  // Plans the change. Free, non-destructive plans run at once. Others come back pending, and
  // the UI shows plan.effects in a confirm dialog, then approves and executes the plan.
  plan: activeWorkspaceProcedure
    .input(planFirewallInput)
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
