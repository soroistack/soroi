import type { McpRefusal } from "~/features/mcp/server/service";
import {
  consentInput,
  consentRequestInput,
  revokeGrantInput,
} from "~/features/mcp/mcp";
import {
  denyConsent,
  findActiveGrant,
  grantConsent,
  listAgentNames,
  listGrantsForUser,
  readConsentRequest,
  revokeGrant,
} from "~/features/mcp/server/service";
import {
  createTRPCRouter,
  protectedProcedure,
  trpcError,
  workspaceProcedure,
} from "~/platform/trpc";

function consentError(refusal: McpRefusal) {
  return trpcError(
    refusal.reason === "expired" ? "PRECONDITION_FAILED" : "NOT_FOUND",
    refusal.message,
  );
}

export const mcpRouter = createTRPCRouter({
  // The OAuth consent screen. An invalid code returns a message for the page instead of an error.
  consentRequest: protectedProcedure
    .input(consentRequestInput)
    .query(async ({ ctx, input }) => {
      const request = await readConsentRequest(ctx.db, {
        consentCode: input.consentCode,
        userId: ctx.user.id,
      });
      if (!request.ok) return { ok: false as const, message: request.message };
      return {
        ok: true as const,
        clientName: request.clientName,
        redirect: request.redirect,
        justRegistered: request.justRegistered,
        current: await findActiveGrant(ctx.db, {
          userId: ctx.user.id,
          clientId: request.clientId,
        }),
      };
    }),

  // Stores the grant and issues the authorization code. Returns where the browser goes next.
  consent: protectedProcedure
    .input(consentInput)
    .mutation(async ({ ctx, input }) => {
      const result = await grantConsent(ctx.db, {
        ...input,
        userId: ctx.user.id,
      });
      if (!result.ok) throw consentError(result);
      return { redirectUri: result.redirectUri };
    }),

  deny: protectedProcedure
    .input(consentRequestInput)
    .mutation(async ({ ctx, input }) => {
      const denied = await denyConsent(ctx.db, {
        consentCode: input.consentCode,
        userId: ctx.user.id,
      });
      if (!denied.ok) throw consentError(denied);
      return { redirectUri: denied.redirectUri };
    }),

  grants: protectedProcedure.query(({ ctx }) =>
    listGrantsForUser(ctx.db, ctx.user.id),
  ),

  revoke: protectedProcedure
    .input(revokeGrantInput)
    .mutation(async ({ ctx, input }) => {
      const result = await revokeGrant(ctx.db, {
        grantId: input.grantId,
        userId: ctx.user.id,
      });
      if (!result.ok) throw trpcError("NOT_FOUND", "Connection not found.");
      return { ok: true };
    }),

  // Grant ID to client name, so plans and audit events can say "Claude Code via MCP".
  agentNames: workspaceProcedure.query(({ ctx }) =>
    listAgentNames(ctx.db, ctx.workspace.id),
  ),
});
