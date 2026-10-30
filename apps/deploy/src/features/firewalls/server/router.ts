import { z } from "zod/v4";
import {
  FIREWALL_OPERATIONS,
  planFirewallInput,
} from "~/features/firewalls/firewalls";
import {
  getFirewallDetail,
  listFirewalls,
} from "~/features/firewalls/server/service";
import { createPlanProcedures } from "~/features/operations/server/plan-procedures";
import {
  createTRPCRouter,
  trpcError,
  workspaceProcedure,
} from "~/platform/trpc";

export const firewallsRouter = createTRPCRouter({
  list: workspaceProcedure.query(({ ctx }) =>
    listFirewalls(ctx.db, ctx.workspace.id),
  ),

  get: workspaceProcedure
    .input(z.object({ firewallId: z.string() }))
    .query(async ({ ctx, input }) => {
      const firewall = await getFirewallDetail(
        ctx.db,
        ctx.workspace.id,
        input.firewallId,
      );
      if (!firewall) throw trpcError("NOT_FOUND", "Firewall not found.");
      return firewall;
    }),

  ...createPlanProcedures(planFirewallInput, FIREWALL_OPERATIONS),
});
