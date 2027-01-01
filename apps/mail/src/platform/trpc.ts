import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { z, ZodError } from "zod/v4";
import { ALL_BOXES } from "~/features/mailbox/box-name";
import { ownMailbox, ownMailboxes } from "~/features/mailbox/server/service";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";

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

export const userProcedure = publicProcedure.use(async ({ next }) => {
  const user = await auth.user();
  if (!user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Sign in first." });
  }
  return next({ ctx: { user } });
});

const whichBox = z.object({ box: z.number().int() });

export const mailboxesProcedure = userProcedure
  .input(whichBox)
  .use(async ({ ctx, input, next }) =>
    next({
      ctx: {
        mailboxes:
          input.box === ALL_BOXES
            ? await ownMailboxes(ctx.db, ctx.user)
            : [await ownMailbox(ctx.db, ctx.user, input.box)],
      },
    }),
  );

export const mailboxProcedure = userProcedure
  .input(whichBox)
  .use(async ({ ctx, input, next }) =>
    next({ ctx: { mailbox: await ownMailbox(ctx.db, ctx.user, input.box) } }),
  );
