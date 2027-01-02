import type { Actor } from "~/platform/actor";
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { z, ZodError } from "zod/v4";
import { isAdminRole } from "~/features/members/roles";
import { personalActor } from "~/features/personal/server/actor";
import { openWorkspace } from "~/features/spaces/server/app-access";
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

// The tRPC route runs inside a TanStack Start request, so the auth adapter reads its cookie.
export const userProcedure = publicProcedure.use(async ({ next }) => {
  const user = await auth.user();
  if (!user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Sign in first." });
  }
  return next({ ctx: { user } });
});

export const memberProcedure = userProcedure.use(async ({ ctx, next }) => {
  const named = ctx.headers.get("x-workspace-id");
  const current =
    (await auth.workspaces.current()) ??
    (named ? await openWorkspace(auth, named) : null);
  if (!current) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Pick a workspace first.",
    });
  }
  const actor: Actor = {
    userId: ctx.user.id,
    workspaceId: current.workspace.id,
    isAdmin: isAdminRole(current.role),
  };
  return next({ ctx: { actor } });
});

// Personal chats, outside every workspace. The actor's space is the only thing that differs, so the
// same services answer for both, and neither side can read a row of the other.
export const personalProcedure: typeof memberProcedure = userProcedure.use(
  async ({ next }) => {
    const actor = personalActor(await auth.session());
    if (!actor) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Connect the app again to open personal chats.",
      });
    }
    return next({ ctx: { actor } });
  },
);

/** A procedure of one of the two spaces. Routers that serve both take it as a parameter. */
export type SpaceProcedure = typeof memberProcedure;
