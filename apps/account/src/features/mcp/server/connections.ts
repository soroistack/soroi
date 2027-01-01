import type { Db } from "@soroi/auth";
import type { AccessLevel, McpAppId } from "@soroi/mcp";
import { pg } from "@soroi/auth";
import { ACCESS_LEVELS } from "@soroi/mcp";
import { UNNAMED_CLIENT } from "~/features/mcp/mcp";
import { accessOf, setAccess } from "~/features/mcp/server/access";
import { mcpOAuth } from "~/features/mcp/server/oauth";
import { pool } from "~/platform/db";

const main = pg(pool);

type ConnectionRow = {
  id: string;
  client_name: string;
  label: string | null;
  workspace_id: string | null;
  created_at: Date;
  last_used_at: Date | null;
};

export async function hasActiveConnection(
  db: Db,
  args: { userId: string; clientId: string },
) {
  const rows = await db.query(
    `select 1 from mcp.connections where user_id = $1 and client_id = $2 and revoked_at is null`,
    [args.userId, args.clientId],
  );
  return rows.length > 0;
}

async function activeConnection(
  args: { userId: string; clientId: string },
  db: Db = main,
) {
  const [row] = await db.query<ConnectionRow>(
    `select id, client_name, label, workspace_id, created_at, last_used_at from mcp.connections
     where user_id = $1 and client_id = $2 and revoked_at is null`,
    [args.userId, args.clientId],
  );
  return row ?? null;
}

// The agent behind an access token. Null after the person revoked it.
// Apps show clientName as the author of the agent's changes, so the person's own name wins.
export async function findActiveConnection(args: {
  userId: string;
  clientId: string;
}) {
  const row = await activeConnection(args);
  return row
    ? {
        id: row.id,
        clientName: row.label ?? row.client_name,
        workspaceId: row.workspace_id,
      }
    : null;
}

const NOT_VALID = {
  ok: false as const,
  message: "This connection request is not valid. Connect the agent again.",
};

// Reads a pending consent. Only the person who started it may see or answer it.
// When the agent is connected already, its name, workspace and access fill the form.
export async function readConsent(args: {
  consentCode: string;
  userId: string;
}) {
  const pending = await mcpOAuth().pending(args);
  if (!pending) return NOT_VALID;
  if (pending.expired) {
    return {
      ok: false as const,
      message: "This connection request expired. Connect the agent again.",
    };
  }
  const existing = await activeConnection({
    userId: args.userId,
    clientId: pending.clientId,
  });
  return {
    ok: true as const,
    clientName: pending.clientName ?? UNNAMED_CLIENT,
    redirect: pending.redirect,
    justRegistered: pending.justRegistered,
    label: existing?.label ?? null,
    workspaceId: existing?.workspace_id ?? null,
    workspaces: await accessOf(args.userId, existing?.id ?? null),
  };
}

// Saves the connection with its name, workspace and access, and issues the authorization code.
// Connecting the same agent again keeps its id, so apps still know the plans and changes it made before.
export async function approveConsent(args: {
  consentCode: string;
  userId: string;
  label: string | null;
  workspaceId: string;
  levels: Partial<Record<McpAppId, AccessLevel>>;
}) {
  const { consentCode, userId, workspaceId } = args;
  const pending = await mcpOAuth().pending({ consentCode, userId });
  if (!pending || pending.expired) return NOT_VALID;
  const clientName = pending.clientName ?? UNNAMED_CLIENT;
  return main.transaction(async (tx) => {
    const member = await tx.query(
      `select 1 from auth.members where user_id = $1 and workspace_id = $2`,
      [userId, workspaceId],
    );
    if (member.length === 0) {
      return {
        ok: false as const,
        message: "You are not a member of that workspace. Pick another one.",
      };
    }
    const [row] = await tx.query<{ id: string; is_new: boolean }>(
      `with updated as (
         update mcp.connections set client_name = $3, label = $4, workspace_id = $5
         where user_id = $1 and client_id = $2 and revoked_at is null returning id
       ), inserted as (
         insert into mcp.connections (user_id, client_id, client_name, label, workspace_id)
         select $1, $2, $3, $4, $5 where not exists (select 1 from updated) returning id
       )
       select id, false as is_new from updated union all select id, true from inserted`,
      [userId, pending.clientId, clientName, args.label, workspaceId],
    );
    if (!row) throw new Error("The connection was not saved.");
    if (row.is_new) {
      await tx.query("select auth.queue_access_notice($1, 'agent', $2)", [
        userId,
        args.label ?? clientName,
      ]);
    }
    for (const level of ACCESS_LEVELS) {
      const apps = (Object.keys(args.levels) as McpAppId[]).filter(
        (app) => args.levels[app] === level,
      );
      if (apps.length === 0) continue;
      await setAccess(
        { userId, connectionId: row.id, workspaceId, apps, level },
        tx,
      );
    }
    const redirectUri = await mcpOAuth().approve({ consentCode, userId }, tx);
    if (!redirectUri) throw new Error("The consent was answered twice.");
    return { ok: true as const, redirectUri };
  });
}

export async function denyConsent(args: {
  consentCode: string;
  userId: string;
}) {
  const redirectUri = await mcpOAuth().deny(args);
  return redirectUri ? { ok: true as const, redirectUri } : NOT_VALID;
}

// The person's connected agents, newest first.
export async function listConnections(userId: string) {
  const rows = await main.query<ConnectionRow>(
    `select id, client_name, label, workspace_id, created_at, last_used_at from mcp.connections
     where user_id = $1 and revoked_at is null order by created_at desc`,
    [userId],
  );
  return rows.map((row) => ({
    id: row.id,
    clientName: row.client_name,
    label: row.label,
    workspaceId: row.workspace_id,
    createdAt: row.created_at,
    lastUsedAt: row.last_used_at,
  }));
}

// Moves an agent to another workspace. It takes effect on the agent's next call, without connecting again.
export async function setConnectionWorkspace(args: {
  userId: string;
  id: string;
  workspaceId: string;
}) {
  const rows = await main.query(
    `update mcp.connections set workspace_id = $3
     where id = $1 and user_id = $2 and revoked_at is null
       and exists (select 1 from auth.members where user_id = $2 and workspace_id = $3)
     returning id`,
    [args.id, args.userId, args.workspaceId],
  );
  return rows.length > 0 ? { ok: true as const } : { ok: false as const };
}

export async function renameConnection(args: {
  userId: string;
  id: string;
  label: string | null;
}) {
  const rows = await main.query(
    `update mcp.connections set label = $3
     where id = $1 and user_id = $2 and revoked_at is null returning id`,
    [args.id, args.userId, args.label],
  );
  return rows.length > 0 ? { ok: true as const } : { ok: false as const };
}

// Ends the agent's tokens at once. It must go through consent again to reconnect.
export async function revokeConnection(args: { userId: string; id: string }) {
  return main.transaction(async (tx) => {
    const [row] = await tx.query<{ client_id: string }>(
      `update mcp.connections set revoked_at = now()
       where id = $1 and user_id = $2 and revoked_at is null returning client_id`,
      [args.id, args.userId],
    );
    if (!row) return { ok: false as const };
    await mcpOAuth().revokeConnection(
      { clientId: row.client_id, userId: args.userId },
      tx,
    );
    return { ok: true as const };
  });
}

// Writes last_used_at at most once a minute per connection.
export async function touchConnection(id: string) {
  await main.query(
    `update mcp.connections set last_used_at = now()
     where id = $1 and (last_used_at is null or last_used_at < now() - interval '1 minute')`,
    [id],
  );
}
