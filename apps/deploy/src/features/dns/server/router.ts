import { z } from "zod/v4";
import { DNS_OPERATIONS, planDnsInput, zoneInput } from "~/features/dns/dns";
import {
  exportZonefile,
  getDnsZone,
  listDnsZones,
  refreshZone,
} from "~/features/dns/server/service";
import { createPlanProcedures } from "~/features/operations/server/plan-procedures";
import { activeWorkspaceProcedure } from "~/features/workspaces/server/active-workspace-procedure";
import {
  createTRPCRouter,
  trpcError,
  workspaceProcedure,
} from "~/platform/trpc";

export const dnsRouter = createTRPCRouter({
  list: workspaceProcedure.query(({ ctx }) =>
    listDnsZones(ctx.db, ctx.workspace.id),
  ),

  get: workspaceProcedure
    .input(z.object({ zoneId: z.string() }))
    .query(async ({ ctx, input }) => {
      const zone = await getDnsZone(ctx.db, ctx.workspace.id, input.zoneId);
      if (!zone) throw trpcError("NOT_FOUND", "Zone not found.");
      return zone;
    }),

  // A live read from the cloud. Dokkr keeps no copy of the zonefile.
  exportZonefile: workspaceProcedure
    .input(zoneInput)
    .mutation(({ ctx, input }) =>
      exportZonefile(ctx.db, ctx.workspace.id, input.zoneId),
    ),

  // Reads the zone again, e.g. after the user changed the nameservers at the registrar.
  refresh: activeWorkspaceProcedure
    .input(zoneInput)
    .mutation(({ ctx, input }) =>
      refreshZone(ctx.db, ctx.workspace.id, input.zoneId),
    ),

  ...createPlanProcedures(planDnsInput, DNS_OPERATIONS),
});
