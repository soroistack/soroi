import { z } from "zod/v4";
import { createPlanProcedures } from "~/features/operations/server/plan-procedures";
import {
  getVolume,
  listAttachTargets,
  listVolumes,
  quoteVolumePrice,
} from "~/features/volumes/server/service";
import {
  planVolumeInput,
  quoteVolumeInput,
  VOLUME_OPERATIONS,
} from "~/features/volumes/volumes";
import {
  createTRPCRouter,
  trpcError,
  workspaceProcedure,
} from "~/platform/trpc";

export const volumesRouter = createTRPCRouter({
  list: workspaceProcedure.query(({ ctx }) =>
    listVolumes(ctx.db, ctx.workspace.id),
  ),

  get: workspaceProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const volume = await getVolume(ctx.db, ctx.workspace.id, input.id);
      if (!volume) throw trpcError("NOT_FOUND", "Volume not found.");
      return volume;
    }),

  // Servers of the workspace that a volume can attach to.
  attachTargets: workspaceProcedure.query(({ ctx }) =>
    listAttachTargets(ctx.db, ctx.workspace.id),
  ),

  // Live price for the create dialog. Selling price without VAT.
  quote: workspaceProcedure
    .input(quoteVolumeInput)
    .query(({ input }) => quoteVolumePrice(input)),

  ...createPlanProcedures(planVolumeInput, VOLUME_OPERATIONS),
});
