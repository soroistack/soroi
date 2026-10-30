import { z } from "zod/v4";
import {
  LOAD_BALANCER_OPERATIONS,
  planLoadBalancerInput,
} from "~/features/load-balancers/load-balancers";
import {
  getLoadBalancerDetail,
  listLoadBalancerPrices,
  listLoadBalancers,
} from "~/features/load-balancers/server/service";
import { createPlanProcedures } from "~/features/operations/server/plan-procedures";
import {
  createTRPCRouter,
  trpcError,
  workspaceProcedure,
} from "~/platform/trpc";

export const loadBalancersRouter = createTRPCRouter({
  list: workspaceProcedure.query(({ ctx }) =>
    listLoadBalancers(ctx.db, ctx.workspace.id),
  ),

  get: workspaceProcedure
    .input(z.object({ loadBalancerId: z.string() }))
    .query(async ({ ctx, input }) => {
      const detail = await getLoadBalancerDetail(
        ctx.db,
        ctx.workspace.id,
        input.loadBalancerId,
      );
      if (!detail) throw trpcError("NOT_FOUND", "Load balancer not found.");
      return detail;
    }),

  // Selling prices per type and location. Excludes VAT.
  prices: workspaceProcedure.query(() => listLoadBalancerPrices()),

  ...createPlanProcedures(planLoadBalancerInput, LOAD_BALANCER_OPERATIONS),
});
