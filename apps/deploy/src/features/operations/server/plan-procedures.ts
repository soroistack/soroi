import type { TRPCError } from "@trpc/server";
import type { z } from "zod/v4";
import type {
  OperationsDeps,
  Refusal,
  RefusalReason,
} from "~/features/operations/server/service";
import { planIdInput } from "~/features/operations/operations";
import {
  approvePlan,
  defaultOperationsDeps,
  executePlan,
  getPlan,
  runOperation,
} from "~/features/operations/server/service";
import { activeWorkspaceProcedure } from "~/features/workspaces/server/active-workspace-procedure";
import { trpcError } from "~/platform/trpc";

export const REFUSAL_CODES: Record<RefusalReason, TRPCError["code"]> = {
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
  destructive: "PRECONDITION_FAILED",
  failed: "UNPROCESSABLE_CONTENT",
};

// Turns an engine refusal into the TRPCError the caller reads.
export function unwrapRefusal<T extends { ok: true }>(result: T | Refusal) {
  if (!result.ok) throw trpcError(REFUSAL_CODES[result.reason], result.message);
  return result;
}

// The `plan` and `confirm` procedures of a feature router. Spread them into the router.
// plan: free, non-destructive plans run at once. Others come back pending for the confirm dialog.
// confirm: the person confirmed the dialog for a plan they made. It approves and executes the plan.
export function createPlanProcedures<
  TInput extends z.ZodType<{ operation: string; input: unknown }>,
>(
  planInput: TInput,
  operations: readonly string[],
  // Tests pass their own registry and guards.
  deps: OperationsDeps = defaultOperationsDeps,
) {
  const plan = activeWorkspaceProcedure
    .input(planInput)
    .mutation(async ({ ctx, input }) => {
      const request: { operation: string; input: unknown } = input;
      const planned = unwrapRefusal(
        await runOperation(
          ctx.db,
          {
            workspace: ctx.workspace,
            actor: { type: "user", userId: ctx.user.id },
            operation: request.operation,
            input: request.input,
          },
          deps,
        ),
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
    });

  const confirm = activeWorkspaceProcedure
    .input(planIdInput)
    .mutation(async ({ ctx, input }) => {
      const found = await getPlan(ctx.db, {
        planId: input.planId,
        workspaceId: ctx.workspace.id,
      });
      // Only the person who planned it confirms it here. Other plans go through the approvals page.
      if (
        !found ||
        !operations.includes(found.operation) ||
        found.actor.type !== "user" ||
        found.actor.userId !== ctx.user.id
      ) {
        throw trpcError("NOT_FOUND", "Plan not found.");
      }
      if (found.status === "pending") {
        unwrapRefusal(
          await approvePlan(ctx.db, {
            planId: found.id,
            workspace: ctx.workspace,
            user: ctx.user,
          }),
        );
      }
      const executed = unwrapRefusal(
        await executePlan(
          ctx.db,
          {
            planId: found.id,
            workspace: ctx.workspace,
            actor: { type: "user", userId: ctx.user.id },
          },
          deps,
        ),
      );
      return { plan: executed.plan, result: executed.result };
    });

  return { plan, confirm };
}
