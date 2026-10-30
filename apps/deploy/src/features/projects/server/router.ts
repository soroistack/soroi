import { TRPCError } from "@trpc/server";
import { createPlanProcedures } from "~/features/operations/server/plan-procedures";
import {
  PROJECT_OPERATIONS,
  planProjectInput,
} from "~/features/projects/projects";
import { getLaunchOptions } from "~/features/projects/server/service";
import { createTRPCRouter, workspaceProcedure } from "~/platform/trpc";

export const projectsRouter = createTRPCRouter({
  launchOptions: workspaceProcedure.query(async ({ ctx }) => {
    try {
      return await getLaunchOptions(ctx.db, ctx.workspace);
    } catch (error) {
      if (error instanceof TRPCError) throw error;
      throw new TRPCError({
        code: "SERVICE_UNAVAILABLE",
        message: "Prices are unavailable right now. Try again in a minute.",
        cause: error,
      });
    }
  }),

  ...createPlanProcedures(planProjectInput, PROJECT_OPERATIONS),
});
