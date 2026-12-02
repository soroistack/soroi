import { z } from "zod/v4";
import { DATA_COPY_MAX_BYTES } from "~/features/offsite-backups/offsite-backups";
import {
  dataCopiesForApp,
  latestCopies,
  offsiteConfigFromEnv,
} from "~/features/offsite-backups/server/service";
import { createTRPCRouter, workspaceProcedure } from "~/platform/trpc";

export const offsiteBackupsRouter = createTRPCRouter({
  forInstance: workspaceProcedure
    .input(z.object({ instanceId: z.uuid() }))
    .query(async ({ ctx, input }) => ({
      configured: (await offsiteConfigFromEnv()) !== null,
      copies: await latestCopies(ctx.db, {
        workspaceId: ctx.workspace.id,
        instanceId: input.instanceId,
        now: new Date(),
      }),
    })),
  // Rows carry the workspace, so another workspace's app ID returns no copies.
  forApp: workspaceProcedure
    .input(z.object({ appId: z.uuid() }))
    .query(async ({ ctx, input }) => ({
      configured: (await offsiteConfigFromEnv()) !== null,
      maxBytes: DATA_COPY_MAX_BYTES,
      ...(await dataCopiesForApp(ctx.db, {
        workspaceId: ctx.workspace.id,
        appId: input.appId,
        now: new Date(),
      })),
    })),
});
