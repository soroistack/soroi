import type { WorkspaceRefusal } from "~/features/workspaces/workspaces";
import type { DbOrTx } from "~/platform/db";
import { relayClaimsFromRequest } from "@soroi/mcp";
import { eq } from "drizzle-orm";
import { actorFromRelay } from "~/features/mcp/server/relay-actor";
import { McpGrant, OauthClient } from "~/features/mcp/server/schema";
import { workspaceAccess } from "~/features/workspaces/server/service";

const UNNAMED_CLIENT = "Unnamed agent";

export interface McpAuthFailure {
  ok: false;
  reason: "invalid_token" | WorkspaceRefusal;
}

// Soroi Account forwards each MCP call with a relay token. Account already checked the person's
// access setting; Deploy still checks membership and that Deploy is enabled for the workspace.
export async function authenticateMcpRequest(
  db: DbOrTx,
  request: Request,
  secret: string,
  now = new Date(),
) {
  const claims = relayClaimsFromRequest(request, secret, "deploy", now);
  if (!claims) return { ok: false, reason: "invalid_token" } as McpAuthFailure;
  const access = await workspaceAccess(db, claims.userId, claims.workspaceId);
  if (!access.ok) return { ok: false, reason: access.reason } as McpAuthFailure;
  return {
    ok: true as const,
    workspace: access.workspace,
    actor: actorFromRelay(claims),
  };
}

// Client names of the old OAuth grants in the workspace, so plans made before Soroi MCP keep their label.
export async function listAgentNames(db: DbOrTx, workspaceId: string) {
  const rows = await db
    .select({ id: McpGrant.id, clientName: OauthClient.name })
    .from(McpGrant)
    .leftJoin(OauthClient, eq(OauthClient.clientId, McpGrant.oauthClientId))
    .where(eq(McpGrant.workspaceId, workspaceId));
  return Object.fromEntries(
    rows.map((row) => [row.id, row.clientName ?? UNNAMED_CLIENT]),
  );
}
