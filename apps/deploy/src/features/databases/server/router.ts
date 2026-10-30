import { tracked } from "@trpc/server";
import { z } from "zod/v4";
import { operatorCan } from "~/features/admin/server/operator-procedure";
import {
  DATABASE_OPERATIONS,
  planDatabaseInput,
  revealCredentialsInput,
} from "~/features/databases/databases";
import {
  getBackupTimeline,
  getConnectionInfo,
  getCreateDatabaseOptions,
  getDatabaseDetail,
  getDatabaseMetrics,
  getTestRestoreHistory,
  listDatabaseRows,
  listFailedTestRestores,
  loadDatabaseLiveMetrics,
  listPendingReveals,
  revealCredentials,
} from "~/features/databases/server/service";
import { createPlanProcedures } from "~/features/operations/server/plan-procedures";
import { activeWorkspaceProcedure } from "~/features/workspaces/server/active-workspace-procedure";
import {
  createTRPCRouter,
  trpcError,
  workspaceProcedure,
} from "~/platform/trpc";
import { systemClock } from "~/providers/hetzner/clock";

const byId = z.object({ id: z.string() });

// Agents report every few seconds. Hetzner CPU metrics have a 10-second step.
const LIVE_INTERVAL_MS = 10_000;

export const databasesRouter = createTRPCRouter({
  // Summaries with the last backup time and the monthly price.
  list: workspaceProcedure.query(({ ctx }) =>
    listDatabaseRows(ctx.db, ctx.workspace.id),
  ),

  get: workspaceProcedure
    .input(byId)
    .query(({ ctx, input }) =>
      getDatabaseDetail(ctx.db, ctx.workspace.id, input.id),
    ),

  metrics: workspaceProcedure
    .input(byId)
    .query(({ ctx, input }) =>
      getDatabaseMetrics(ctx.db, ctx.workspace.id, input.id),
    ),

  // Backups plus the recoverable window, for the point-in-time slider.
  // The latest heartbeat and server CPU, again every 10 seconds.
  liveMetrics: workspaceProcedure.input(byId).subscription(async function* ({
    ctx,
    input,
    signal,
  }) {
    while (!signal?.aborted) {
      const live = await loadDatabaseLiveMetrics(
        ctx.db,
        ctx.workspace.id,
        input.id,
      );
      yield tracked(String(Date.now()), live);
      try {
        await systemClock.sleep(LIVE_INTERVAL_MS, signal);
      } catch {
        return;
      }
    }
  }),

  backups: workspaceProcedure
    .input(byId)
    .query(({ ctx, input }) =>
      getBackupTimeline(ctx.db, ctx.workspace.id, input.id),
    ),

  testRestores: workspaceProcedure
    .input(byId)
    .query(({ ctx, input }) =>
      getTestRestoreHistory(ctx.db, ctx.workspace.id, input.id),
    ),

  // Host, port, database and user. Never the password.
  connectionInfo: workspaceProcedure
    .input(byId)
    .query(({ ctx, input }) =>
      getConnectionInfo(ctx.db, ctx.workspace.id, input.id),
    ),

  // Sizes with prices per location and the default location, for the create form.
  options: workspaceProcedure.query(async ({ ctx }) => {
    try {
      return await getCreateDatabaseOptions(ctx.db, ctx.workspace);
    } catch (error) {
      console.error("Database create options are unavailable", error);
      throw trpcError(
        "SERVICE_UNAVAILABLE",
        "Sizes and prices are unavailable right now. Try again in a minute.",
      );
    }
  }),

  pendingReveals: workspaceProcedure.input(byId).query(({ ctx, input }) =>
    listPendingReveals(ctx.db, {
      workspaceId: ctx.workspace.id,
      userId: ctx.user.id,
      databaseId: input.id,
    }),
  ),

  // Shows a new password once. A second call returns NOT_FOUND.
  revealCredentials: activeWorkspaceProcedure
    .input(revealCredentialsInput)
    .mutation(async ({ ctx, input }) => {
      const revealed = await revealCredentials(ctx.db, {
        workspaceId: ctx.workspace.id,
        userId: ctx.user.id,
        revealId: input.revealId,
      });
      if (!revealed)
        throw trpcError(
          "NOT_FOUND",
          "This password was already shown or has expired. Rotate it to get a new one.",
        );
      return revealed;
    }),

  // Operators see failed test restores across workspaces.
  failedTestRestores: operatorCan("workspaces.view")
    .input(z.object({ days: z.number().int().min(1).max(90).default(30) }))
    .query(({ ctx, input }) =>
      listFailedTestRestores(
        ctx.db,
        new Date(Date.now() - input.days * 86_400_000),
      ),
    ),

  ...createPlanProcedures(planDatabaseInput, DATABASE_OPERATIONS),
});
