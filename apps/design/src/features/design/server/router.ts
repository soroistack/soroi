import { z } from "zod/v4";
import { opSchema } from "~/features/design/design";
import { applyOps } from "~/features/design/server/apply-ops";
import { getDocument, listChanges } from "~/features/design/server/queries";
import { createTRPCRouter, projectProcedure, trpcError } from "~/platform/trpc";

export const designRouter = createTRPCRouter({
  document: projectProcedure.query(({ ctx }) =>
    getDocument(ctx.db, ctx.project.id),
  ),

  changes: projectProcedure.query(({ ctx }) =>
    listChanges(ctx.db, ctx.project.id),
  ),

  save: projectProcedure
    .input(z.object({ ops: z.array(opSchema).min(1).max(2000) }))
    .mutation(async ({ ctx, input }) => {
      const result = await applyOps(ctx.db, ctx.project.id, input.ops, {
        source: "editor",
        actor: ctx.user.name,
      });
      if (!result.ok) throw trpcError("BAD_REQUEST", result.error);
      return { version: result.version };
    }),
});
