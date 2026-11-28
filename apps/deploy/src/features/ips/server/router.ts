import { IP_OPERATIONS, planIpInput } from "~/features/ips/ips";
import { listIpPrices, listIps } from "~/features/ips/server/service";
import { createPlanProcedures } from "~/features/operations/server/plan-procedures";
import { createTRPCRouter, workspaceProcedure } from "~/platform/trpc";

export const ipsRouter = createTRPCRouter({
  list: workspaceProcedure.query(({ ctx }) =>
    listIps(ctx.db, ctx.workspace.id),
  ),

  // Selling prices per location for the create dialogs. Excludes VAT.
  prices: workspaceProcedure.query(() => listIpPrices()),

  ...createPlanProcedures(planIpInput, IP_OPERATIONS),
});
