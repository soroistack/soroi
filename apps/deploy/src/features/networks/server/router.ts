import { z } from "zod/v4";
import {
  NETWORK_OPERATIONS,
  planNetworkInput,
} from "~/features/networks/networks";
import {
  getNetworkDetail,
  listNetworks,
} from "~/features/networks/server/service";
import { createPlanProcedures } from "~/features/operations/server/plan-procedures";
import {
  createTRPCRouter,
  trpcError,
  workspaceProcedure,
} from "~/platform/trpc";

export const networksRouter = createTRPCRouter({
  list: workspaceProcedure.query(({ ctx }) =>
    listNetworks(ctx.db, ctx.workspace.id),
  ),

  get: workspaceProcedure
    .input(z.object({ networkId: z.string() }))
    .query(async ({ ctx, input }) => {
      const network = await getNetworkDetail(
        ctx.db,
        ctx.workspace.id,
        input.networkId,
      );
      if (!network) throw trpcError("NOT_FOUND", "Network not found.");
      return network;
    }),

  ...createPlanProcedures(planNetworkInput, NETWORK_OPERATIONS),
});
