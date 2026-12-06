import { colorsOfMembers } from "@soroi/suite";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { z } from "zod/v4";
import { endGrants } from "~/features/access/server/end-grants";
import { rotationItems } from "~/features/access/server/rotation";
import { logActivity } from "~/features/activity/server/log";
import { auth } from "~/platform/auth";
import { authUser } from "~/platform/auth-tables";
import {
  project,
  projectAccess,
  item,
  rotationDismissal,
  secret,
} from "~/platform/schema";
import {
  createTRPCRouter,
  editProcedure,
  memberProcedure,
  projectAdminProcedure,
} from "~/platform/trpc";

const person = z.object({ userId: z.uuid() });

export const accessRouter = createTRPCRouter({
  // People with access can see who else has it. Admins see it for every project.
  people: memberProcedure
    .input(z.object({ projectId: z.uuid() }))
    .query(async ({ ctx, input }) => {
      const [found] = await ctx.db
        .select()
        .from(project)
        .where(
          and(
            eq(project.id, input.projectId),
            eq(project.workspaceId, ctx.workspace.id),
          ),
        );
      const grants = found
        ? await ctx.db
            .select({
              accessId: projectAccess.id,
              userId: projectAccess.userId,
              name: authUser.name,
              email: authUser.email,
              canEdit: projectAccess.canEdit,
              grantedAt: projectAccess.grantedAt,
              revokedAt: projectAccess.revokedAt,
            })
            .from(projectAccess)
            .leftJoin(authUser, eq(authUser.id, projectAccess.userId))
            .where(eq(projectAccess.projectId, found.id))
            .orderBy(desc(projectAccess.revokedAt), asc(authUser.email))
        : [];
      const isAdmin = ctx.role !== "member";
      const mine = grants.find(
        (row) => row.userId === ctx.user.id && !row.revokedAt,
      );
      if (!found || (!isAdmin && !mine)) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Project not found.",
        });
      }

      const members = await auth.workspaces.members();
      const colors = colorsOfMembers(ctx.workspace.id, members);
      const rows = grants.map((row) => ({
        ...row,
        color: colors.get(row.userId) ?? null,
      }));
      const active = rows.filter((row) => !row.revokedAt);
      return {
        project: {
          id: found.id,
          name: found.name,
          keyVersion: found.keyVersion,
        },
        canManage: isAdmin,
        hasAccess: Boolean(mine),
        canEdit: mine?.canEdit ?? false,
        meId: ctx.user.id,
        active,
        past: rows.filter((row) => row.revokedAt),
        candidates: (isAdmin ? members : [])
          .filter(
            (member) => !active.some((row) => row.userId === member.user.id),
          )
          .map((member) => member.user),
        rotation: await rotationItems(ctx.db, {
          workspaceId: ctx.workspace.id,
          projectIds: [found.id],
        }),
        now: new Date(),
      };
    }),

  grant: projectAdminProcedure
    .input(person.extend({ canEdit: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const members = await auth.workspaces.members();
      if (!members.some((member) => member.user.id === input.userId)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Invite the person to the workspace first.",
        });
      }
      const [existing] = await ctx.db
        .select()
        .from(projectAccess)
        .where(
          and(
            eq(projectAccess.projectId, ctx.project.id),
            eq(projectAccess.userId, input.userId),
            isNull(projectAccess.revokedAt),
          ),
        );
      await ctx.db.transaction(async (tx) => {
        if (existing) {
          await tx
            .update(projectAccess)
            .set({ canEdit: input.canEdit })
            .where(eq(projectAccess.id, existing.id));
        } else {
          await tx.insert(projectAccess).values({
            projectId: ctx.project.id,
            userId: input.userId,
            canEdit: input.canEdit,
            grantedBy: ctx.user.id,
          });
        }
        await logActivity(tx, {
          workspaceId: ctx.workspace.id,
          projectId: ctx.project.id,
          actorId: ctx.user.id,
          subjectId: input.userId,
          action: existing ? "access.change" : "access.grant",
          label: ctx.project.name,
          ip: ctx.ip,
        });
      });
      return { ok: true };
    }),

  revoke: projectAdminProcedure
    .input(person)
    .mutation(async ({ ctx, input }) => {
      const ended = await ctx.db.transaction((tx) =>
        endGrants(tx, {
          workspaceId: ctx.workspace.id,
          userId: input.userId,
          actorId: ctx.user.id,
          ip: ctx.ip,
          projectId: ctx.project.id,
        }),
      );
      const toRotate = await rotationItems(ctx.db, {
        workspaceId: ctx.workspace.id,
        userId: input.userId,
        projectIds: [ctx.project.id],
      });
      return { ended: ended.length, toRotate: toRotate.length };
    }),

  // An editor says this secret is safe to keep after this revoke (e.g. a note with no access data).
  dismiss: editProcedure
    .input(z.object({ accessId: z.uuid(), secretId: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      const [grant] = await ctx.db
        .select()
        .from(projectAccess)
        .where(
          and(
            eq(projectAccess.id, input.accessId),
            eq(projectAccess.projectId, ctx.project.id),
            isNotNull(projectAccess.revokedAt),
          ),
        );
      const [target] = await ctx.db
        .select({ id: secret.id, name: secret.name })
        .from(secret)
        .where(
          and(
            eq(secret.id, input.secretId),
            eq(secret.projectId, ctx.project.id),
          ),
        );
      const [endToEnd] = target
        ? []
        : await ctx.db
            .select({ id: item.id })
            .from(item)
            .where(
              and(
                eq(item.id, input.secretId),
                eq(item.projectId, ctx.project.id),
              ),
            );
      if (!grant || !(target || endToEnd)) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Revoke or secret not found.",
        });
      }
      await ctx.db
        .insert(rotationDismissal)
        .values({
          accessId: grant.id,
          secretId: input.secretId,
          dismissedBy: ctx.user.id,
        })
        .onConflictDoNothing();
      await logActivity(ctx.db, {
        workspaceId: ctx.workspace.id,
        projectId: ctx.project.id,
        secretId: input.secretId,
        actorId: ctx.user.id,
        subjectId: grant.userId,
        action: target ? "rotation.dismiss" : "item.keep",
        label: target ? target.name : ctx.project.name,
        ip: ctx.ip,
      });
      return { ok: true };
    }),
});
