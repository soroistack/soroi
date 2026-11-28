import { z } from "zod/v4";
import { getOwnedApp } from "~/features/apps/server/service";
import { BUCKET_OPERATIONS, planBucketInput } from "~/features/buckets/buckets";
import {
  bucketsAllowedForUser,
  bucketsNotAvailable,
  getAppBucketView,
  listWorkspaceBuckets,
} from "~/features/buckets/server/service";
import { createPlanProcedures } from "~/features/operations/server/plan-procedures";
import { createTRPCRouter, workspaceProcedure } from "~/platform/trpc";

const bucketsProcedure = workspaceProcedure.use(async ({ ctx, next }) => {
  if (!(await bucketsAllowedForUser(ctx.db, ctx.user.id))) {
    throw bucketsNotAvailable();
  }
  return next();
});

export const bucketsRouter = createTRPCRouter({
  // The shell and pages read it to hide buckets from everyone but the platform owner.
  access: workspaceProcedure.query(async ({ ctx }) => ({
    allowed: await bucketsAllowedForUser(ctx.db, ctx.user.id),
  })),

  list: bucketsProcedure.query(({ ctx }) =>
    listWorkspaceBuckets(ctx.db, ctx.workspace.id),
  ),

  forApp: bucketsProcedure
    .input(z.object({ appId: z.uuid() }))
    .query(async ({ ctx, input }) => {
      const app = await getOwnedApp(ctx.db, ctx.workspace.id, input.appId);
      return getAppBucketView(ctx.db, ctx.workspace.id, app);
    }),

  ...createPlanProcedures(planBucketInput, BUCKET_OPERATIONS),
});
