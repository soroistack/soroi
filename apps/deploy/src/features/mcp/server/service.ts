import type { McpScope } from "~/features/operations/operations";
import type { DbOrTx } from "~/platform/db";
import { and, desc, eq, isNull, lt, or } from "drizzle-orm";
import { recordEvent } from "~/features/audit/server/service";
import { actorFromGrant } from "~/features/mcp/server/grant-actor";
import {
  denyAuthorization,
  findAccessToken,
  findPendingAuthorization,
  issueAuthorizationCode,
  revokeClientTokens,
} from "~/features/mcp/server/oauth";
import { McpGrant, OauthClient } from "~/features/mcp/server/schema";
import { Workspace } from "~/features/workspaces/server/schema";
import { resolveWorkspace } from "~/features/workspaces/server/service";

export interface McpRefusal {
  ok: false;
  reason: "not_found" | "expired";
  message: string;
}

const UNNAMED_CLIENT = "Unnamed agent";

const CONSENT_NOT_FOUND: McpRefusal = {
  ok: false,
  reason: "not_found",
  message: "This connection request is not valid. Connect the agent again.",
};

// Reads a pending OAuth consent request. Only the user who started it may see or answer it.
export async function readConsentRequest(
  db: DbOrTx,
  args: { consentCode: string; userId: string },
  now = new Date(),
) {
  const pending = await findPendingAuthorization(db, args, now);
  if (!pending) return CONSENT_NOT_FOUND;
  if (pending.expired) {
    return {
      ok: false,
      reason: "expired",
      message: "This connection request expired. Connect the agent again.",
    } satisfies McpRefusal;
  }
  return {
    ok: true as const,
    authorizationId: pending.authorization.id,
    clientId: pending.authorization.clientId,
    clientName: pending.clientName ?? UNNAMED_CLIENT,
  };
}

// The user's current choices for the client, to prefill the consent form.
export async function findActiveGrant(
  db: DbOrTx,
  args: { userId: string; clientId: string },
) {
  const [grant] = await db
    .select({
      workspaceId: McpGrant.workspaceId,
      scope: McpGrant.scope,
      spendCapCents: McpGrant.spendCapCents,
    })
    .from(McpGrant)
    .where(
      and(
        eq(McpGrant.userId, args.userId),
        eq(McpGrant.oauthClientId, args.clientId),
        isNull(McpGrant.revokedAt),
      ),
    );
  return grant ?? null;
}

// Stores the user's choices for the client, replacing an earlier grant, and issues the
// authorization code. Returns the client's redirect with the code.
export async function grantConsent(
  db: DbOrTx,
  args: {
    consentCode: string;
    userId: string;
    workspaceId: string;
    scope: McpScope;
    spendCapCents: number;
  },
  now = new Date(),
) {
  const request = await readConsentRequest(db, args, now);
  if (!request.ok) return request;
  const membership = await resolveWorkspace(db, args.userId, args.workspaceId);
  if (!membership) return CONSENT_NOT_FOUND;

  return db.transaction(async (tx) => {
    await tx
      .update(McpGrant)
      .set({ revokedAt: now })
      .where(
        and(
          eq(McpGrant.userId, args.userId),
          eq(McpGrant.oauthClientId, request.clientId),
          isNull(McpGrant.revokedAt),
        ),
      );
    const [grant] = await tx
      .insert(McpGrant)
      .values({
        userId: args.userId,
        workspaceId: args.workspaceId,
        oauthClientId: request.clientId,
        scope: args.scope,
        spendCapCents: args.spendCapCents,
      })
      .returning({ id: McpGrant.id });
    if (!grant) throw new Error("MCP grant insert returned no row.");
    await recordEvent(tx, {
      workspaceId: args.workspaceId,
      actor: { type: "user", id: args.userId, label: null },
      type: "agent.connected",
      subject: { type: "agent", id: grant.id, label: request.clientName },
      details: { scope: args.scope, spendCapCents: args.spendCapCents },
    });
    const redirectUri = await issueAuthorizationCode(
      tx,
      { authorizationId: request.authorizationId, grantId: grant.id },
      now,
    );
    return { ok: true as const, grantId: grant.id, redirectUri };
  });
}

// The person refused the agent. Returns the client's redirect with access_denied.
export async function denyConsent(
  db: DbOrTx,
  args: { consentCode: string; userId: string },
) {
  const redirectUri = await denyAuthorization(db, args);
  return redirectUri ? { ok: true as const, redirectUri } : CONSENT_NOT_FOUND;
}

export interface McpAuthFailure {
  ok: false;
  reason: "missing_token" | "invalid_token" | "no_grant" | "not_member";
}

function bearerToken(headers: Headers) {
  const match = /^Bearer\s+(\S+)$/i.exec(headers.get("authorization") ?? "");
  return match?.[1] ?? null;
}

// Maps an OAuth access token to the user's grant, workspace and MCP actor.
// The token table holds sha256 hashes. Membership comes from Soroi Account on every request.
export async function authenticateMcpRequest(
  db: DbOrTx,
  headers: Headers,
  now = new Date(),
) {
  const token = bearerToken(headers);
  if (!token) return { ok: false, reason: "missing_token" } as McpAuthFailure;

  const access = await findAccessToken(db, token, now);
  if (!access) return { ok: false, reason: "invalid_token" } as McpAuthFailure;

  const [grant] = await db
    .select()
    .from(McpGrant)
    .where(
      and(
        eq(McpGrant.userId, access.userId),
        eq(McpGrant.oauthClientId, access.clientId),
        isNull(McpGrant.revokedAt),
      ),
    );
  if (!grant) return { ok: false, reason: "no_grant" } as McpAuthFailure;

  const membership = await resolveWorkspace(
    db,
    grant.userId,
    grant.workspaceId,
  );
  if (!membership) return { ok: false, reason: "not_member" } as McpAuthFailure;

  await touchGrant(db, grant.id, now);
  return {
    ok: true as const,
    grant,
    workspace: membership.workspace,
    actor: actorFromGrant(grant),
  };
}

// Writes lastUsedAt at most once a minute per grant.
async function touchGrant(db: DbOrTx, grantId: string, now: Date) {
  await db
    .update(McpGrant)
    .set({ lastUsedAt: now })
    .where(
      and(
        eq(McpGrant.id, grantId),
        or(
          isNull(McpGrant.lastUsedAt),
          lt(McpGrant.lastUsedAt, new Date(now.getTime() - 60_000)),
        ),
      ),
    );
}

const grantColumns = {
  id: McpGrant.id,
  clientName: OauthClient.name,
  workspaceId: McpGrant.workspaceId,
  workspaceName: Workspace.name,
  scope: McpGrant.scope,
  spendCapCents: McpGrant.spendCapCents,
  createdAt: McpGrant.createdAt,
  lastUsedAt: McpGrant.lastUsedAt,
};

// The user's active agent connections, newest first.
export async function listGrantsForUser(db: DbOrTx, userId: string) {
  const rows = await db
    .select(grantColumns)
    .from(McpGrant)
    .leftJoin(OauthClient, eq(OauthClient.clientId, McpGrant.oauthClientId))
    .innerJoin(Workspace, eq(Workspace.id, McpGrant.workspaceId))
    .where(and(eq(McpGrant.userId, userId), isNull(McpGrant.revokedAt)))
    .orderBy(desc(McpGrant.createdAt));
  return rows.map((row) => ({
    ...row,
    clientName: row.clientName ?? UNNAMED_CLIENT,
  }));
}

// Client names of every grant in the workspace, revoked ones included, so old plans keep their label.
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

// Revokes the grant and deletes the client's OAuth tokens and pending codes for this user.
// The agent must go through consent again to reconnect.
export async function revokeGrant(
  db: DbOrTx,
  args: { grantId: string; userId: string },
) {
  return db.transaction(async (tx) => {
    const [grant] = await tx
      .update(McpGrant)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(McpGrant.id, args.grantId),
          eq(McpGrant.userId, args.userId),
          isNull(McpGrant.revokedAt),
        ),
      )
      .returning({
        oauthClientId: McpGrant.oauthClientId,
        workspaceId: McpGrant.workspaceId,
      });
    if (!grant) return { ok: false as const, reason: "not_found" as const };
    const [client] = await tx
      .select({ name: OauthClient.name })
      .from(OauthClient)
      .where(eq(OauthClient.clientId, grant.oauthClientId));
    await recordEvent(tx, {
      workspaceId: grant.workspaceId,
      actor: { type: "user", id: args.userId, label: null },
      type: "agent.disconnected",
      subject: {
        type: "agent",
        id: args.grantId,
        label: client?.name ?? UNNAMED_CLIENT,
      },
    });
    await revokeClientTokens(tx, {
      clientId: grant.oauthClientId,
      userId: args.userId,
    });
    return { ok: true as const };
  });
}
