import { z } from "zod/v4";
import {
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
});
