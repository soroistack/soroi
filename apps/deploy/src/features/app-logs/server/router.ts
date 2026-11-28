import { tracked } from "@trpc/server";
import { z } from "zod/v4";
import {
  logExportInput,
  logPageInput,
  logTailInput,
} from "~/features/app-logs/app-logs";
import {
  clearAppLogs,
  exportAppLogs,
  listAppLogs,
  watchAppLogs,
} from "~/features/app-logs/server/service";
import { activeWorkspaceProcedure } from "~/features/workspaces/server/active-workspace-procedure";
import { createTRPCRouter, workspaceProcedure } from "~/platform/trpc";

export const appLogsRouter = createTRPCRouter({
  list: workspaceProcedure
    .input(logPageInput)
    .query(({ ctx, input }) => listAppLogs(ctx.db, ctx.workspace.id, input)),

  // New lines as the agent sends them. The event ID is the last line ID, so a reconnect resumes there.
  tail: workspaceProcedure.input(logTailInput).subscription(async function* ({
    ctx,
    input,
    signal,
  }) {
    const resumed = Number(input.lastEventId);
    const after =
      Number.isSafeInteger(resumed) && resumed > input.after
        ? resumed
        : input.after;
    for await (const event of watchAppLogs(ctx.db, {
      ...input,
      workspaceId: ctx.workspace.id,
      after,
      signal,
    })) {
      yield tracked(String(event.lines.at(-1)?.id ?? after), event);
    }
  }),

  export: workspaceProcedure
    .input(logExportInput)
    .query(({ ctx, input }) => exportAppLogs(ctx.db, ctx.workspace.id, input)),

  clear: activeWorkspaceProcedure
    .input(z.object({ appId: z.uuid() }))
    .mutation(({ ctx, input }) =>
      clearAppLogs(ctx.db, {
        workspaceId: ctx.workspace.id,
        appId: input.appId,
        actor: {
          type: "user",
          id: ctx.user.id,
          label: ctx.user.name,
        },
      }),
    ),
});
