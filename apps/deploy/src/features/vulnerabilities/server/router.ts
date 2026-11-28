import { getVulnerabilityPage } from "~/features/vulnerabilities/server/service";
import { createTRPCRouter, protectedProcedure } from "~/platform/trpc";

export const vulnerabilitiesRouter = createTRPCRouter({
  // The feeds are public and the same for everyone, so this is not a workspace read.
  // Reading the page records the visit: that is what marks later patches as new.
  page: protectedProcedure.query(({ ctx }) =>
    getVulnerabilityPage(ctx.db, ctx.user.id, new Date()),
  ),
});
