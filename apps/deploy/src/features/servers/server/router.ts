import { tracked, TRPCError } from "@trpc/server";
import { getResource } from "~/features/cloud-resources/server/service";
import { createPlanProcedures } from "~/features/operations/server/plan-procedures";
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
import {
  createTRPCRouter,
  trpcError,
  workspaceProcedure,
} from "~/platform/trpc";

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

  ...createPlanProcedures(planServerInput, SERVER_OPERATIONS),
});
