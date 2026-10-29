import type {
  Refusal,
  RefusalReason,
} from "~/features/operations/server/service";
import { tracked, TRPCError } from "@trpc/server";
import { getResource } from "~/features/cloud-resources/server/service";
import { planIdInput } from "~/features/operations/operations";
import {
  approvePlan,
  executePlan,
  getPlan,
  runOperation,
} from "~/features/operations/server/service";
import { watchLiveMetrics } from "~/features/servers/server/metrics";
import {
  getCreateOptions,
  getServerDetail,
  getServerMetrics,
  listServers,
  loadLiveMetrics,
  refreshServer,
} from "~/features/servers/server/service";
import {
  LIVE_METRICS_INTERVAL_MS,
  planServerInput,
  SERVER_OPERATIONS,
  serverIdInput,
  serverMetricsInput,
} from "~/features/servers/servers";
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

const OPERATIONS: readonly string[] = SERVER_OPERATIONS;

const NOT_FOUND = () => trpcError("NOT_FOUND", "Server not found.");

export const serversRouter = createTRPCRouter({
  list: workspaceProcedure.query(({ ctx }) =>
    listServers(ctx.db, ctx.workspace.id),
  ),

  get: workspaceProcedure.input(serverIdInput).query(async ({ ctx, input }) => {
    const server = await getServerDetail(ctx.db, ctx.workspace.id, input.id);
    if (!server) throw NOT_FOUND();
    return server;
  }),

  createOptions: workspaceProcedure.query(async ({ ctx }) => {
    try {
      return await getCreateOptions(ctx.db, ctx.workspace);
    } catch (error) {
      if (error instanceof TRPCError) throw error;
      throw new TRPCError({
        code: "SERVICE_UNAVAILABLE",
        message:
          "Server types and prices are unavailable right now. Try again in a minute.",
        cause: error,
      });
    }
  }),

  metrics: workspaceProcedure
    .input(serverMetricsInput)
    .query(async ({ ctx, input }) => {
      const metrics = await getServerMetrics(ctx.db, ctx.workspace.id, input);
      if (!metrics) throw NOT_FOUND();
      return metrics;
    }),

  // Streams the last 5 minutes of CPU and network every 10 seconds.
  liveMetrics: workspaceProcedure
    .input(serverIdInput)
    .subscription(async function* ({ ctx, input, signal }) {
      const row = await getResource(
        ctx.db,
        ctx.workspace.id,
        "server",
        input.id,
      );
      if (!row) throw NOT_FOUND();
      for await (const points of watchLiveMetrics(
        () => loadLiveMetrics(ctx.db, row),
        { intervalMs: LIVE_METRICS_INTERVAL_MS, signal },
      )) {
        yield tracked(String(points.at(-1)?.t ?? 0), points);
      }
    }),

  // Reads the server from Hetzner after its actions finish, so the page shows the new state.
  refresh: workspaceProcedure
    .input(serverIdInput)
    .mutation(async ({ ctx, input }) => {
      const row = await refreshServer(ctx.db, ctx.workspace.id, input.id);
      if (!row) throw NOT_FOUND();
      return { id: row.id, status: row.data.status };
    }),

  // Plans the change. Free, non-destructive plans run at once. Others come back
  // pending, and the UI shows plan.effects in a ConfirmDialog before `confirm`.
  plan: activeWorkspaceProcedure
    .input(planServerInput)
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
