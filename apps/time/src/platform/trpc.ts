import type { Actor } from "~/platform/actor";
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { z, ZodError } from "zod/v4";
import { isAdminRole } from "~/features/members/roles";
import { resolveTimeZone } from "~/features/people/server/service";
import { timeZoneFromCookie } from "~/features/people/time-zone-cookie";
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
  const current = await auth.workspaces.current();
  if (!current) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Pick a workspace first.",
    });
  }
  const timeZone = await resolveTimeZone(
    ctx.db,
    ctx.user.id,
    timeZoneFromCookie(ctx.headers.get("cookie")),
  );
  const actor: Actor = {
    userId: ctx.user.id,
    workspaceId: current.workspace.id,
    isAdmin: isAdminRole(current.role),
    timeZone,
  };
  return next({ ctx: { workspace: current.workspace, actor } });
});

export const adminProcedure = memberProcedure.use(({ ctx, next }) => {
  if (!ctx.actor.isAdmin) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only owners and admins can do this.",
    });
  }
  return next();
});
