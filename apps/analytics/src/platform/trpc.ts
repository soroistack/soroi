import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { z, ZodError } from "zod/v4";
import { viewerFromHeaders } from "~/features/accounts/server/service";

export const createTRPCContext = async ({ headers }: { headers: Headers }) => {
  const viewer = await viewerFromHeaders(headers);
  return { viewer, headers };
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
      message: "Log in to continue",
    });
  }
  if (!ctx.viewer.workspaceId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Pick a workspace first",
    });
  }
  // Sites and stats belong to the active Soroi workspace, so every member sees them.
  return next({ ctx: { viewer: ctx.viewer, ownerId: ctx.viewer.workspaceId } });
});

export function notFound(message = "Not found") {
  return new TRPCError({ code: "NOT_FOUND", message });
}

export function badRequest(message: string) {
  return new TRPCError({ code: "BAD_REQUEST", message });
}
