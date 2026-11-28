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
  if (!ctx.viewer)
    throw new TRPCError({
      code: "UNAUTHORIZED",
      message: "Log in to continue",
    });
  return next({ ctx: { viewer: ctx.viewer } });
});

export function trpcError(code: TRPCError["code"], message: string) {
  return new TRPCError({ code, message });
}

// Maps a service failure to the tRPC error with the same meaning.
export function failure(res: { status: number; message: string }) {
  const code =
    res.status === 400
      ? "BAD_REQUEST"
      : res.status === 401
        ? "UNAUTHORIZED"
        : res.status === 403
          ? "FORBIDDEN"
          : res.status === 404
            ? "NOT_FOUND"
            : "CONFLICT";
  return new TRPCError({ code, message: res.message });
}
