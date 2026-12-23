import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import { getReport, listReports } from "~/features/reports/server/reports";
import { createTRPCRouter, projectProcedure } from "~/platform/trpc";

export const reportsRouter = createTRPCRouter({
  list: projectProcedure.query(({ ctx }) => ({
    now: new Date(),
    reports: listReports(ctx.db, { projectId: ctx.project.id }),
  })),

  get: projectProcedure
    .input(z.object({ reportId: z.number().int() }))
    .query(({ ctx, input }) => {
      const found = getReport(ctx.db, ctx.project.id, input.reportId);
      if (!found)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Report not found.",
        });
      return { report: found, now: new Date() };
    }),
});
