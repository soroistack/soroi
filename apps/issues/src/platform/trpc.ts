import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { z, ZodError } from "zod/v4";
import { auth } from "~/features/accounts/server/auth";
import { publishChange } from "~/features/live/server/live-bus";
import { ensureWorkspaceSetup } from "~/features/workspaces/server/service";

export const createTRPCContext = async () => {
  const user = await auth.user();
  return { viewer: user };
};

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

export const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.viewer) {
    throw new TRPCError({
      code: "UNAUTHORIZED",
      message: "Sign in to continue",
    });
  }
  return next({ ctx: { viewer: ctx.viewer } });
});

// Every board call runs in the session's active workspace. Rows of other workspaces answer NOT_FOUND.
// A change that succeeds tells the workspace's open boards to reload.
export const workspaceProcedure = protectedProcedure.use(
  async ({ ctx, next, type }) => {
    const current = await auth.workspaces.current();
    if (!current) {
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: "Create a workspace first",
      });
    }
    await ensureWorkspaceSetup(current.workspace.id, current.workspace.name);
    const result = await next({
      ctx: {
        viewer: ctx.viewer,
        workspace: {
          id: current.workspace.id,
          name: current.workspace.name,
          role: current.role,
        },
      },
    });
    if (type === "mutation" && result.ok) publishChange(current.workspace.id);
    return result;
  },
);

export const manageProcedure = workspaceProcedure.use(({ ctx, next }) => {
  if (ctx.workspace.role === "member") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only owners and admins can change this",
    });
  }
  return next();
});

export function notFound(message = "Not found") {
  return new TRPCError({ code: "NOT_FOUND", message });
}

export function badRequest(message: string) {
  return new TRPCError({ code: "BAD_REQUEST", message });
}
