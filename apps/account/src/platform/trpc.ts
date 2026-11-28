import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { z, ZodError } from "zod/v4";
import { auth } from "~/platform/auth";

export const createTRPCContext = ({ headers }: { headers: Headers }) => ({
  headers,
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

// The tRPC route runs inside a TanStack Start request, so the auth adapter reads its cookie.
export const userProcedure = publicProcedure.use(async ({ next }) => {
  const user = await auth.user();
  if (!user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Sign in first." });
  }
  return next({ ctx: { user } });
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
