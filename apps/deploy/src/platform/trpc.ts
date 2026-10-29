import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { z, ZodError } from "zod/v4";
import { auth } from "~/features/accounts/server/auth";
import { isOperator } from "~/features/accounts/server/operators";
import { resolveWorkspace } from "~/features/workspaces/server/service";
import { db } from "~/platform/db";

export const WORKSPACE_HEADER = "x-orbit-workspace";

export const createTRPCContext = async ({ headers }: { headers: Headers }) => {
  const session = await auth.api.getSession({ headers });
  return { db, session, headers };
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
export const createCallerFactory = t.createCallerFactory;

export const publicProcedure = t.procedure;

export const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.session?.user) {
    throw new TRPCError({
      code: "UNAUTHORIZED",
      message: "Sign in to continue.",
    });
  }
  return next({ ctx: { session: ctx.session, user: ctx.session.user } });
});

// Resolves the workspace the request acts on. Every tenant query must go through this procedure.
export const workspaceProcedure = protectedProcedure.use(
  async ({ ctx, next }) => {
    const membership = await resolveWorkspace(
      ctx.db,
      ctx.user.id,
      ctx.headers.get(WORKSPACE_HEADER),
    );
    if (!membership) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "You are not a member of this workspace.",
      });
    }
    return next({
      ctx: { workspace: membership.workspace, workspaceRole: membership.role },
    });
  },
);

export const operatorProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (!isOperator(ctx.user)) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }
  return next();
});

export function trpcError(code: TRPCError["code"], message: string) {
  return new TRPCError({ code, message });
}
