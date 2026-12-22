import { initTRPC, TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import superjson from "superjson";
import { z, ZodError } from "zod/v4";
import { viewerFromHeaders } from "~/platform/auth";
import { db } from "~/platform/db";
import { statusDb } from "~/platform/postgres";
import { project } from "~/platform/schema";

export const createTRPCContext = async ({ headers }: { headers: Headers }) => ({
  db,
  statusDb,
  headers,
  viewer: await viewerFromHeaders(headers),
});

export type TRPCContext = Awaited<ReturnType<typeof createTRPCContext>>;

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

// Projects, monitors, incidents and status pages belong to the active Soroi workspace,
// so every member of it sees and changes them.
export const memberProcedure = publicProcedure.use(({ ctx, next }) => {
  if (!ctx.viewer)
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Sign in first." });
  if (!ctx.viewer.workspaceId)
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Pick a workspace first.",
    });
  return next({
    ctx: {
      workspaceId: ctx.viewer.workspaceId,
      actor: { userId: ctx.viewer.id, workspaceId: ctx.viewer.workspaceId },
    },
  });
});

export const projectProcedure = memberProcedure
  .input(z.object({ project: z.string() }))
  .use(({ ctx, input, next }) => {
    const found = ctx.db
      .select()
      .from(project)
      .where(
        and(
          eq(project.id, input.project),
          eq(project.workspaceId, ctx.workspaceId),
        ),
      )
      .get();
    if (!found)
      throw new TRPCError({ code: "NOT_FOUND", message: "Project not found." });
    return next({ ctx: { project: found } });
  });
