import { colorsOfMembers } from "@soroi/suite";
import { and, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod/v4";
import { auth } from "~/platform/auth";
import { authUser } from "~/platform/auth-tables";
import { activity, project, projectAccess } from "~/platform/schema";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const actor = alias(authUser, "actor");
const subject = alias(authUser, "subject");

export const activityRouter = createTRPCRouter({
  // Admins read the whole workspace log. Others read the log of the projects they can open.
  list: memberProcedure
    .input(
      z.object({
        projectId: z.uuid().optional(),
        secretId: z.uuid().optional(),
        userId: z.uuid().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const mine = ctx.db
        .select({ id: projectAccess.projectId })
        .from(projectAccess)
        .innerJoin(project, eq(project.id, projectAccess.projectId))
        .where(
          and(
            eq(project.workspaceId, ctx.workspace.id),
            eq(projectAccess.userId, ctx.user.id),
            isNull(projectAccess.revokedAt),
          ),
        );
      const rows = await ctx.db
        .select({
          id: activity.id,
          action: activity.action,
          label: activity.label,
          projectId: activity.projectId,
          secretId: activity.secretId,
          ip: activity.ip,
          at: activity.at,
          actorId: activity.actorId,
          actorName: actor.name,
          actorEmail: actor.email,
          subjectId: activity.subjectId,
          subjectName: subject.name,
          subjectEmail: subject.email,
          projectName: project.name,
        })
        .from(activity)
        .leftJoin(actor, eq(actor.id, activity.actorId))
        .leftJoin(subject, eq(subject.id, activity.subjectId))
        .leftJoin(project, eq(project.id, activity.projectId))
        .where(
          and(
            eq(activity.workspaceId, ctx.workspace.id),
            ctx.role === "member"
              ? inArray(activity.projectId, mine)
              : undefined,
            input.projectId
              ? eq(activity.projectId, input.projectId)
              : undefined,
            input.secretId ? eq(activity.secretId, input.secretId) : undefined,
            input.userId
              ? or(
                  eq(activity.actorId, input.userId),
                  eq(activity.subjectId, input.userId),
                )
              : undefined,
          ),
        )
        .orderBy(desc(activity.at))
        .limit(200);
      const colors = colorsOfMembers(
        ctx.workspace.id,
        await auth.workspaces.members(),
      );
      return {
        rows: rows.map((row) => ({
          ...row,
          actorColor: row.actorId ? (colors.get(row.actorId) ?? null) : null,
        })),
        now: new Date(),
      };
    }),
});
