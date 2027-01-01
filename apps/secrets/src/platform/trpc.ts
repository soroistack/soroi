import { initTRPC, TRPCError } from "@trpc/server";
import { and, eq, isNull } from "drizzle-orm";
import superjson from "superjson";
import { z, ZodError } from "zod/v4";
import { auth } from "~/platform/auth";
import { db, type DbOrTx } from "~/platform/db";
import { device, project, projectAccess } from "~/platform/schema";

export const createTRPCContext = ({ headers }: { headers: Headers }) => ({
  db,
  headers,
  ip: headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
});

export type TRPCContext = ReturnType<typeof createTRPCContext>;

const t = initTRPC.context<TRPCContext>().create({
  transformer: superjson,
  errorFormatter: ({ shape, error }) => ({
    ...shape,
    message:
      shape.data.code === "INTERNAL_SERVER_ERROR"
        ? "Something went wrong. Try again."
        : shape.message,
    data: {
      ...shape.data,
      zodError:
        error.cause instanceof ZodError
          ? z.flattenError(error.cause as ZodError<Record<string, unknown>>)
          : null,
    },
  }),
});

export const createTRPCRouter = t.router;
export const publicProcedure = t.procedure;

// A phone can revoke a desktop but cannot delete its token, so a revoked device's token stops here.
// Returns the token id for a device call, null for a browser session.
export async function checkDevice(db: DbOrTx) {
  const current = await auth.session();
  const tokenId =
    current?.session.method === "token" ? current.session.id : null;
  if (!tokenId) return { ok: true as const, tokenId };
  const [known] = await db
    .select()
    .from(device)
    .where(eq(device.tokenId, tokenId));
  if (known?.revokedAt) return { ok: false as const, tokenId };
  if (known && Date.now() - known.lastSeenAt.getTime() > 60_000) {
    await db
      .update(device)
      .set({ lastSeenAt: new Date() })
      .where(eq(device.id, known.id));
  }
  return { ok: true as const, tokenId };
}

export const DEVICE_REMOVED = "This device was removed. Connect it again.";

// The tRPC route runs inside a TanStack Start request, so the auth adapter reads its cookie.
export const userProcedure = publicProcedure.use(async ({ ctx, next }) => {
  const user = await auth.user();
  if (!user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Sign in first." });
  }
  const checked = await checkDevice(ctx.db);
  if (!checked.ok) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: DEVICE_REMOVED });
  }
  return next({ ctx: { user, tokenId: checked.tokenId } });
});

export const memberProcedure = userProcedure.use(async ({ next }) => {
  const current = await auth.workspaces.current();
  if (!current) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Pick a workspace first.",
    });
  }
  return next({ ctx: { workspace: current.workspace, role: current.role } });
});

export const adminProcedure = memberProcedure.use(({ ctx, next }) => {
  if (ctx.role === "member") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only owners and admins can do this.",
    });
  }
  return next();
});

// Admins manage a project's people without a grant of their own. They get no vault key.
export const projectAdminProcedure = adminProcedure
  .input(z.object({ projectId: z.uuid() }))
  .use(async ({ ctx, input, next }) => {
    const [found] = await ctx.db
      .select()
      .from(project)
      .where(
        and(
          eq(project.id, input.projectId),
          eq(project.workspaceId, ctx.workspace.id),
        ),
      );
    if (!found) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Project not found." });
    }
    return next({ ctx: { project: found } });
  });

// The person needs an active grant on the project.
export const projectProcedure = memberProcedure
  .input(z.object({ projectId: z.uuid() }))
  .use(async ({ ctx, input, next }) => {
    const [row] = await ctx.db
      .select({ project, access: projectAccess })
      .from(project)
      .innerJoin(
        projectAccess,
        and(
          eq(projectAccess.projectId, project.id),
          eq(projectAccess.userId, ctx.user.id),
          isNull(projectAccess.revokedAt),
        ),
      )
      .where(
        and(
          eq(project.id, input.projectId),
          eq(project.workspaceId, ctx.workspace.id),
        ),
      );
    if (!row) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Project not found, or you have no access to it.",
      });
    }
    return next({ ctx: { project: row.project, access: row.access } });
  });

export const editProcedure = projectProcedure.use(({ ctx, next }) => {
  if (!ctx.access.canEdit) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You can read this project, but not change it.",
    });
  }
  return next();
});
