import { randomBytes } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { z } from "zod/v4";
import { PLATFORM_IDS } from "~/features/docs/platform-ids";
import { issueCounts } from "~/features/issues/server/queries";
import { projectSummaries } from "~/features/projects/server/summaries";
import { getBaseUrl } from "~/platform/base-url";
import { event, project } from "~/platform/schema";
import {
  createTRPCRouter,
  memberProcedure,
  projectProcedure,
} from "~/platform/trpc";

function slugify(name: string) {
  return (
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "project"
  );
}

export const projectsRouter = createTRPCRouter({
  list: memberProcedure.query(({ ctx }) =>
    projectSummaries(ctx.db, ctx.workspaceId, new Date()),
  ),

  get: projectProcedure.query(({ ctx }) => {
    const base = new URL(getBaseUrl());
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
      dsn: `${base.protocol}//${ctx.project.publicKey}@${base.host}/${ctx.project.id}`,
      counts: issueCounts(ctx.db, ctx.project.id),
      latestEvent: latest ?? null,
      now: new Date(),
    };
  }),

  create: memberProcedure
    .input(
      z.object({
        name: z.string().trim().min(1, "Give the project a name.").max(60),
        platform: z.enum(PLATFORM_IDS),
      }),
    )
    .mutation(({ ctx, input }) => {
      const base = slugify(input.name);
      const exists = (candidate: string) =>
        ctx.db
          .select({ id: project.id })
          .from(project)
          .where(eq(project.id, candidate))
          .get();
      let id = base;
      for (let suffix = 2; exists(id); suffix++) id = `${base}-${suffix}`;
      ctx.db
        .insert(project)
        .values({
          id,
          workspaceId: ctx.workspaceId,
          name: input.name,
          platform: input.platform,
          publicKey: randomBytes(16).toString("hex"),
        })
        .run();
      return { id };
    }),
});
