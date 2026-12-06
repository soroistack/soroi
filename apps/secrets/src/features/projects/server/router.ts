import { and, asc, count, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod/v4";
import { logActivity } from "~/features/activity/server/log";
import { item, project, projectAccess } from "~/platform/schema";
import {
  createTRPCRouter,
  editProcedure,
  memberProcedure,
  projectAdminProcedure,
} from "~/platform/trpc";

const projectName = z
  .string()
  .trim()
  .min(1, "Give the project a name.")
  .max(60);

export const projectsRouter = createTRPCRouter({
  // Members see the projects they can open. Admins see every project, to manage access.
  list: memberProcedure.query(async ({ ctx }) => {
    const isAdmin = ctx.role !== "member";
    const itemCount = ctx.db
      .select({ projectId: item.projectId, n: count().as("item_n") })
      .from(item)
      .where(isNull(item.deletedAt))
      .groupBy(item.projectId)
      .as("item_count");
    const peopleCount = ctx.db
      .select({ projectId: projectAccess.projectId, n: count().as("people_n") })
      .from(projectAccess)
      .where(isNull(projectAccess.revokedAt))
      .groupBy(projectAccess.projectId)
      .as("people_count");
    const mine = ctx.db
      .select({
        projectId: projectAccess.projectId,
        canEdit: projectAccess.canEdit,
      })
      .from(projectAccess)
      .where(
        and(
          eq(projectAccess.userId, ctx.user.id),
          isNull(projectAccess.revokedAt),
        ),
      )
      .as("mine");

    const rows = await ctx.db
      .select({
        id: project.id,
        name: project.name,
        items: sql<number>`coalesce(${itemCount.n}, 0)::int`,
        people: sql<number>`coalesce(${peopleCount.n}, 0)::int`,
        canEdit: mine.canEdit,
        hasAccess: sql<boolean>`${mine.projectId} is not null`,
      })
      .from(project)
      .leftJoin(itemCount, eq(itemCount.projectId, project.id))
      .leftJoin(peopleCount, eq(peopleCount.projectId, project.id))
      .leftJoin(mine, eq(mine.projectId, project.id))
      .where(eq(project.workspaceId, ctx.workspace.id))
      .orderBy(asc(project.name));

    return {
      isAdmin,
      workspace: ctx.workspace,
      projects: isAdmin ? rows : rows.filter((row) => row.hasAccess),
    };
  }),

  rename: editProcedure
    .input(z.object({ name: projectName }))
    .mutation(async ({ ctx, input }) => {
      await ctx.db
        .update(project)
        .set({ name: input.name })
        .where(eq(project.id, ctx.project.id));
      await logActivity(ctx.db, {
        workspaceId: ctx.workspace.id,
        projectId: ctx.project.id,
        actorId: ctx.user.id,
        action: "project.rename",
        label: input.name,
        ip: ctx.ip,
      });
      return { ok: true };
    }),

  delete: projectAdminProcedure.mutation(async ({ ctx }) => {
    await ctx.db.transaction(async (tx) => {
      await tx.delete(project).where(eq(project.id, ctx.project.id));
      await logActivity(tx, {
        workspaceId: ctx.workspace.id,
        projectId: ctx.project.id,
        actorId: ctx.user.id,
        action: "project.delete",
        label: ctx.project.name,
        ip: ctx.ip,
      });
    });
    return { ok: true };
  }),
});
