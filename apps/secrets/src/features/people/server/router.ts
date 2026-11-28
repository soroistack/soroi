import { TRPCError } from "@trpc/server";
import { and, count, eq, isNull } from "drizzle-orm";
import { z } from "zod/v4";
import { endGrants } from "~/features/access/server/end-grants";
import {
  accessHistory,
  rotationItems,
} from "~/features/access/server/rotation";
import { logActivity } from "~/features/activity/server/log";
import { auth, ROLES } from "~/platform/auth";
import { unwrapAuth } from "~/platform/auth-result";
import { authUser } from "~/platform/auth-tables";
import { project, projectAccess } from "~/platform/schema";
import {
  adminProcedure,
  createTRPCRouter,
  memberProcedure,
} from "~/platform/trpc";

const person = z.object({ userId: z.uuid() });

export const peopleRouter = createTRPCRouter({
  list: memberProcedure.query(async ({ ctx }) => {
    const isAdmin = ctx.role !== "member";
    const members = await auth.workspaces.members();
    const grants = await ctx.db
      .select({ userId: projectAccess.userId, projects: count() })
      .from(projectAccess)
      .innerJoin(project, eq(project.id, projectAccess.projectId))
      .where(
        and(
          eq(project.workspaceId, ctx.workspace.id),
          isNull(projectAccess.revokedAt),
        ),
      )
      .groupBy(projectAccess.userId);
    const projectsOf = new Map(grants.map((row) => [row.userId, row.projects]));
    return {
      isAdmin,
      meId: ctx.user.id,
      myRole: ctx.role,
      members: members.map((member) => ({
        ...member,
        projects: projectsOf.get(member.user.id) ?? 0,
      })),
      invites: isAdmin ? await auth.workspaces.invites() : [],
      now: new Date(),
    };
  }),

  invite: adminProcedure
    .input(
      z.object({
        email: z.email("Enter a valid e-mail address."),
        role: z.enum(ROLES),
      }),
    )
    .mutation(({ input }) => unwrapAuth(() => auth.workspaces.invite(input))),

  revokeInvite: adminProcedure
    .input(z.object({ email: z.string() }))
    .mutation(({ input }) =>
      unwrapAuth(() => auth.workspaces.revokeInvite(input)),
    ),

  setRole: adminProcedure
    .input(person.extend({ role: z.enum(ROLES) }))
    .mutation(({ input }) => unwrapAuth(() => auth.workspaces.setRole(input))),

  // Also works for people who already left, to show what they could see.
  get: adminProcedure.input(person).query(async ({ ctx, input }) => {
    const [user] = await ctx.db
      .select()
      .from(authUser)
      .where(eq(authUser.id, input.userId));
    if (!user)
      throw new TRPCError({ code: "NOT_FOUND", message: "Person not found." });
    const members = await auth.workspaces.members();
    const member = members.find((row) => row.user.id === input.userId);
    const history = await accessHistory(ctx.db, ctx.workspace.id, input.userId);
    if (!member && history.length === 0) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Person not found." });
    }
    return {
      user,
      role: member?.role ?? null,
      joinedAt: member?.joinedAt ?? null,
      isMe: user.id === ctx.user.id,
      canRevoke: user.id !== ctx.user.id && member?.role !== "owner",
      history,
      rotation: await rotationItems(ctx.db, {
        workspaceId: ctx.workspace.id,
        userId: input.userId,
      }),
      now: new Date(),
    };
  }),

  // The one-click revoke: ends every grant, removes the person from the workspace
  // (auth also deletes their API tokens there), and returns how many secrets to rotate.
  revokeAll: adminProcedure.input(person).mutation(async ({ ctx, input }) => {
    if (input.userId === ctx.user.id) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "You cannot revoke yourself.",
      });
    }
    const members = await auth.workspaces.members();
    const member = members.find((row) => row.user.id === input.userId);
    if (member) {
      await unwrapAuth(() =>
        auth.workspaces.removeMember({ userId: input.userId }),
      );
    }
    const ended = await ctx.db.transaction(async (tx) => {
      const rows = await endGrants(tx, {
        workspaceId: ctx.workspace.id,
        userId: input.userId,
        actorId: ctx.user.id,
        ip: ctx.ip,
      });
      await logActivity(tx, {
        workspaceId: ctx.workspace.id,
        actorId: ctx.user.id,
        subjectId: input.userId,
        action: "person.revoke",
        label: member?.user.email ?? null,
        ip: ctx.ip,
      });
      return rows;
    });
    const toRotate = await rotationItems(ctx.db, {
      workspaceId: ctx.workspace.id,
      userId: input.userId,
    });
    return {
      projects: ended.length,
      removedFromWorkspace: Boolean(member),
      toRotate: toRotate.length,
    };
  }),
});
