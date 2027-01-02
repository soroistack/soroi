import { desc, eq } from "drizzle-orm";
import { z } from "zod/v4";
import { PLATFORM_IDS } from "~/features/docs/platform-ids";
import { issueCounts } from "~/features/issues/server/queries";
import {
  createProject,
  projectDsn,
} from "~/features/projects/server/create-project";
import { projectSummaries } from "~/features/projects/server/summaries";
import { env } from "~/platform/env";
import { event, project } from "~/platform/schema";
import {
  createTRPCRouter,
  memberProcedure,
  projectProcedure,
} from "~/platform/trpc";

export const projectsRouter = createTRPCRouter({
  list: memberProcedure.query(({ ctx }) =>
    projectSummaries(ctx.db, ctx.workspaceId, new Date()),
  ),

  get: projectProcedure.query(({ ctx }) => {
    // The DSN must show the public URL. getBaseUrl() is the internal one inside the image.
    const base = new URL(env.BASE_URL);
    const latest = ctx.db
      .select({ issueId: event.issueId, timestamp: event.timestamp })
      .from(event)
      .where(eq(event.projectId, ctx.project.id))
      .orderBy(desc(event.timestamp))
      .limit(1)
      .get();
    return {
      id: ctx.project.id,
      name: ctx.project.name,
      platform: ctx.project.platform,
      publicKey: ctx.project.publicKey,
      baseUrl: base.origin,
      dsn: projectDsn(base.origin, ctx.project),
      emailAlerts: ctx.project.emailAlerts,
      counts: issueCounts(ctx.db, { projectId: ctx.project.id }),
      latestEvent: latest ?? null,
      now: new Date(),
    };
  }),

  setEmailAlerts: projectProcedure
    .input(z.object({ on: z.boolean() }))
    .mutation(({ ctx, input }) => {
      ctx.db
        .update(project)
        .set({ emailAlerts: input.on })
        .where(eq(project.id, ctx.project.id))
        .run();
    }),

  create: memberProcedure
    .input(
      z.object({
        name: z.string().trim().min(1, "Give the project a name.").max(60),
        platform: z.enum(PLATFORM_IDS),
      }),
    )
    .mutation(({ ctx, input }) => {
      const { id } = createProject(ctx.db, {
        workspaceId: ctx.workspaceId,
        ...input,
      });
      return { id };
    }),
});
