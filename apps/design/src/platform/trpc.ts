import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { z, ZodError } from "zod/v4";
import { auth } from "~/features/accounts/server/auth";
import { getProjectBySlug } from "~/features/projects/server/service";
import { db } from "~/platform/db";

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

// Every signed-in person can read and edit every project, until workspaces arrive with the shared dev-apps login.
export const projectProcedure = protectedProcedure
  .input(z.object({ project: z.string() }))
  .use(async ({ ctx, input, next }) => {
    const found = await getProjectBySlug(ctx.db, input.project);
    if (!found)
      throw new TRPCError({ code: "NOT_FOUND", message: "Project not found." });
    return next({ ctx: { project: found } });
  });

export function trpcError(code: TRPCError["code"], message: string) {
  return new TRPCError({ code, message });
}
