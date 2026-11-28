import { initTRPC, TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import superjson from "superjson";
import { z, ZodError } from "zod/v4";
import { db } from "~/platform/db";
import { project } from "~/platform/schema";

// The demo has no accounts yet. Every visitor sees every project.
export const createTRPCContext = ({ headers }: { headers: Headers }) => ({
  db,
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

export const projectProcedure = publicProcedure
  .input(z.object({ project: z.string() }))
  .use(({ ctx, input, next }) => {
    const found = ctx.db
      .select()
      .from(project)
      .where(eq(project.id, input.project))
      .get();
    if (!found)
      throw new TRPCError({ code: "NOT_FOUND", message: "Project not found." });
    return next({ ctx: { project: found } });
  });
