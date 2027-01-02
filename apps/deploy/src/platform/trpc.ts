import type { WorkspaceRefusal } from "~/features/workspaces/workspaces";
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { z, ZodError } from "zod/v4";
import { viewerFromHeaders } from "~/features/accounts/server/auth";
import {
  assertApprovalStepUp,
  assertRecentSignIn,
  isApprovalPath,
  isStepUpRequired,
  needsStepUp,
} from "~/features/accounts/server/step-up";
import { operatorAccessOf } from "~/features/admin/server/operator-role";
import {
  markApprovalReauthUsed,
  usedApprovalReauth,
} from "~/features/operations/server/approval-step-up";
import {
  MANAGERS_ONLY,
  memberMayCall,
} from "~/features/workspaces/member-access";
import { workspaceAccess } from "~/features/workspaces/server/service";
import { canManageWorkspace } from "~/features/workspaces/workspaces";
import { db } from "~/platform/db";
import {
  WORKSPACE_CONNECTION_PARAM,
  WORKSPACE_HEADER,
} from "~/platform/workspace-request";

export {
  WORKSPACE_CONNECTION_PARAM,
  WORKSPACE_HEADER,
} from "~/platform/workspace-request";

export const createTRPCContext = async ({
  headers,
  connectionParams = null,
}: {
  headers: Headers;
  connectionParams?: Record<string, string | undefined> | null;
}) => {
  // The Soroi session from the shared cookie. Bearer tokens never sign in here.
  const session = await viewerFromHeaders(headers);
  return { db, session, headers, connectionParams };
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
      // The client sends the person to Soroi Account and back.
      stepUp: isStepUpRequired(error),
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

export const protectedProcedure = t.procedure.use(({ ctx, path, next }) => {
  if (!ctx.session?.user) {
    throw new TRPCError({
      code: "UNAUTHORIZED",
      message: "Sign in to continue.",
    });
  }
  if (needsStepUp(path)) assertRecentSignIn(ctx.session.session);
  return next({ ctx: { session: ctx.session, user: ctx.session.user } });
});

const REFUSAL_MESSAGES: Record<WorkspaceRefusal, string> = {
  no_workspace: "Pick a workspace in Soroi Account first.",
  not_member: "You are not a member of this workspace.",
  not_enabled: "Deploy is not enabled for this workspace.",
};

// Resolves the workspace the request acts on: the one the request names, else the session's
// active Soroi workspace. Every tenant query must go through this procedure. A member may call
// only the mutations that member-access lists.
const resolvedWorkspaceProcedure = protectedProcedure.use(
  async ({ ctx, path, type, next }) => {
    const requested =
      ctx.headers.get(WORKSPACE_HEADER) ??
      (type === "subscription"
        ? (ctx.connectionParams?.[WORKSPACE_CONNECTION_PARAM] ?? null)
        : null);
    const access = await workspaceAccess(
      ctx.db,
      ctx.user.id,
      requested ?? ctx.session.session.workspaceId,
    );
    if (!access.ok) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: REFUSAL_MESSAGES[access.reason],
      });
    }
    if (
      type === "mutation" &&
      !canManageWorkspace(access.role) &&
      !memberMayCall(path)
    ) {
      throw new TRPCError({ code: "FORBIDDEN", message: MANAGERS_ONLY });
    }
    return next({
      ctx: { workspace: access.workspace, workspaceRole: access.role },
    });
  },
);

// Approving follows the workspace's approval level. On "all_2fa" a successful approval uses up
// the session's Account check, so the next approval asks for a new code.
export const workspaceProcedure = resolvedWorkspaceProcedure.use(
  async ({ ctx, path, next }) => {
    if (!isApprovalPath(path)) return next();
    const level = ctx.workspace.approvalLevel;
    const session = ctx.session.session;
    const used =
      level === "all_2fa" ? await usedApprovalReauth(ctx.db, session.id) : null;
    assertApprovalStepUp(level, session, used);
    const result = await next();
    if (result.ok && level === "all_2fa" && session.reauthAt) {
      await markApprovalReauthUsed(ctx.db, session.id, session.reauthAt);
    }
    return result;
  },
);

// The superadmin panel. Everyone else, signed in or not, gets NOT_FOUND, so the console stays hidden.
export const operatorProcedure = t.procedure.use(({ ctx, next }) => {
  const { role } = operatorAccessOf(ctx.session);
  if (!ctx.session || !role) throw new TRPCError({ code: "NOT_FOUND" });
  return next({
    ctx: { session: ctx.session, user: ctx.session.user, operatorRole: role },
  });
});

export function trpcError(code: TRPCError["code"], message: string) {
  return new TRPCError({ code, message });
}
