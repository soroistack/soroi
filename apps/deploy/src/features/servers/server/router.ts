import { tracked, TRPCError } from "@trpc/server";
import { isPlatformOwner } from "~/features/accounts/server/service";
import {
  getLatestHostReadings,
  getServerHostHistory,
  listServerDeployments,
} from "~/features/apps/server/service";
import { getResource } from "~/features/cloud-resources/server/service";
import { getDokkrApp } from "~/features/dokkr-host/server/service";
import { createPlanProcedures } from "~/features/operations/server/plan-procedures";
import {
  deployMarkersOf,
  dokkrDeployMarkersOf,
} from "~/features/servers/deploy-markers";
import { watchLiveMetrics } from "~/features/servers/server/metrics";
import {
  getCreateOptions,
  getServerDetail,
  getServerMetrics,
  listServers,
  loadLiveMetrics,
  refreshServer,
} from "~/features/servers/server/service";
import { getStockHistory } from "~/features/servers/server/stock-history";
import {
  cancelStockWait,
  listStockWaits,
  queueForStock,
} from "~/features/servers/server/stock-queue";
import {
  deployMarksInput,
  hostHistoryInput,
  LIVE_METRICS_INTERVAL_MS,
  METRIC_WINDOWS,
  planServerInput,
  SERVER_OPERATIONS,
  serverIdInput,
  serverMetricsInput,
} from "~/features/servers/servers";
import {
  queueForStockInput,
  stockHistoryInput,
  stockWaitIdInput,
} from "~/features/servers/stock-wait";
import { activeWorkspaceProcedure } from "~/features/workspaces/server/active-workspace-procedure";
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

  // App deploys on the server inside a metrics window, and Dokkr's own when it runs there.
  deployMarks: workspaceProcedure
    .input(deployMarksInput)
    .query(async ({ ctx, input }) => {
      const since = new Date(Date.now() - METRIC_WINDOWS[input.window].ms);
      const [deploys, dokkr] = await Promise.all([
        listServerDeployments(ctx.db, ctx.workspace.id, input.id, since),
        isPlatformOwner(ctx.user)
          ? getDokkrApp(ctx.db, ctx.workspace.id)
          : null,
      ]);
      return [
        ...deployMarkersOf(
          deploys,
          new Set(deploys.map((deploy) => deploy.appId)),
        ),
        ...(dokkr?.serverId === input.id
          ? dokkrDeployMarkersOf(dokkr.deploys)
          : []),
      ].filter((marker) => marker.t >= since.getTime());
    }),

  // The memory and root disk of an app server, from the agent's reports. Null for other servers.
  hostHistory: workspaceProcedure
    .input(hostHistoryInput)
    .query(async ({ ctx, input }) => {
      const row = await getResource(
        ctx.db,
        ctx.workspace.id,
        "server",
        input.id,
      );
      if (!row) throw NOT_FOUND();
      const since = new Date(Date.now() - METRIC_WINDOWS[input.window].ms);
      return getServerHostHistory(ctx.db, ctx.workspace.id, row.id, since);
    }),

  // Streams the last 5 minutes of CPU and network every 10 seconds, with the agent's last
  // disk and memory report.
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
      for await (const live of watchLiveMetrics(
        async () => ({
          points: await loadLiveMetrics(ctx.db, row),
          ...(await getLatestHostReadings(ctx.db, ctx.workspace.id, row.id)),
        }),
        { intervalMs: LIVE_METRICS_INTERVAL_MS, signal },
      )) {
        yield tracked(
          `${live.points.at(-1)?.t ?? 0}:${live.disk?.t ?? 0}`,
          live,
        );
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

  // Launches and resizes that wait until their server type is in stock.
  stockWaits: workspaceProcedure.query(({ ctx }) =>
    listStockWaits(ctx.db, ctx.workspace.id),
  ),

  // Stock is the same for every workspace, so this reads no tenant rows.
  stockHistory: workspaceProcedure
    .input(stockHistoryInput)
    .query(({ ctx, input }) => getStockHistory(ctx.db, input, new Date())),

  queueForStock: activeWorkspaceProcedure
    .input(queueForStockInput)
    .mutation(async ({ ctx, input }) => {
      const queued = await queueForStock(ctx.db, {
        workspace: ctx.workspace,
        userId: ctx.user.id,
        request: input,
      });
      if (!queued.ok) throw trpcError(queued.code, queued.reason);
      return { id: queued.id };
    }),

  cancelStockWait: activeWorkspaceProcedure
    .input(stockWaitIdInput)
    .mutation(async ({ ctx, input }) => {
      const cancelled = await cancelStockWait(ctx.db, {
        workspaceId: ctx.workspace.id,
        id: input.id,
      });
      if (!cancelled.ok) throw trpcError(cancelled.code, cancelled.reason);
      return { id: input.id };
    }),

  ...createPlanProcedures(planServerInput, SERVER_OPERATIONS),
});
