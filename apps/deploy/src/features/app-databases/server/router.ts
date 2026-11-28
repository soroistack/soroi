import { TRPCError, tracked } from "@trpc/server";
import { z } from "zod/v4";
import {
  APP_DATABASE_OPERATIONS,
  planAppDatabaseInput,
  revealAppDatabaseInput,
} from "~/features/app-databases/app-databases";
import {
  getAppDatabase,
  getSharedPostgres,
  listSharedPostgres,
  revealAppDatabasePassword,
} from "~/features/app-databases/server/service";
import { createPlanProcedures } from "~/features/operations/server/plan-procedures";
import { activeWorkspaceProcedure } from "~/features/workspaces/server/active-workspace-procedure";
import {
  createTRPCRouter,
  trpcError,
  workspaceProcedure,
} from "~/platform/trpc";
import { systemClock } from "~/providers/hetzner/clock";

// The agent reports every heartbeat. Restores and copies finish on their own time.
const WATCH_INTERVAL_MS = 10_000;

export const appDatabasesRouter = createTRPCRouter({
  // The shared Postgres of each app server, for the Databases page.
  list: workspaceProcedure.query(({ ctx }) =>
    listSharedPostgres(ctx.db, ctx.workspace.id),
  ),

  get: workspaceProcedure
    .input(z.object({ id: z.string() }))
    .query(({ ctx, input }) =>
      getSharedPostgres(ctx.db, ctx.workspace.id, input.id),
    ),

  // The same detail again every 10 seconds, so restores and new backups show without a reload.
  watch: workspaceProcedure
    .input(z.object({ id: z.string() }))
    .subscription(async function* ({ ctx, input, signal }) {
      while (!signal?.aborted) {
        // A removed instance ends the stream.
        const detail = await getSharedPostgres(
          ctx.db,
          ctx.workspace.id,
          input.id,
        ).catch((error: unknown) => {
          if (error instanceof TRPCError && error.code === "NOT_FOUND") {
            return null;
          }
          throw error;
        });
        if (!detail) return;
        yield tracked(String(Date.now()), detail);
        try {
          await systemClock.sleep(WATCH_INTERVAL_MS, signal);
        } catch {
          return;
        }
      }
    }),

  // The Database section of an app page. Never holds a password.
  forApp: workspaceProcedure
    .input(z.object({ appId: z.string() }))
    .query(({ ctx, input }) =>
      getAppDatabase(ctx.db, {
        workspaceId: ctx.workspace.id,
        appId: input.appId,
        userId: ctx.user.id,
      }),
    ),

  // Shows a new password once. A second call returns NOT_FOUND.
  reveal: activeWorkspaceProcedure
    .input(revealAppDatabaseInput)
    .mutation(async ({ ctx, input }) => {
      const revealed = await revealAppDatabasePassword(ctx.db, {
        workspaceId: ctx.workspace.id,
        userId: ctx.user.id,
        revealId: input.revealId,
      });
      if (!revealed) {
        throw trpcError(
          "NOT_FOUND",
          "This password was already shown or has expired. Rotate it to get a new one.",
        );
      }
      return revealed;
    }),

  ...createPlanProcedures(planAppDatabaseInput, APP_DATABASE_OPERATIONS),
});
