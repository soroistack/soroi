import type { Db } from "@soroi/auth";
import { pg } from "@soroi/auth";
import { UNNAMED_CLIENT } from "~/features/mcp/mcp";
import { mcpOAuth } from "~/features/mcp/server/oauth";
import { pool } from "~/platform/db";

const main = pg(pool);

type ConnectionRow = {
  id: string;
  client_id: string;
  client_name: string;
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

// The agent behind an access token. Null after the person revoked it.
export async function findActiveConnection(
  args: { userId: string; clientId: string },
  db: Db = main,
) {
  const [row] = await db.query<ConnectionRow>(
    `select id, client_id, client_name, created_at, last_used_at from mcp.connections
     where user_id = $1 and client_id = $2 and revoked_at is null`,
    [args.userId, args.clientId],
  );
  return row ? { id: row.id, clientName: row.client_name } : null;
}

const NOT_VALID = {
  ok: false as const,
  message: "This connection request is not valid. Connect the agent again.",
};

// Reads a pending consent. Only the person who started it may see or answer it.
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
  return {
    ok: true as const,
    clientName: pending.clientName ?? UNNAMED_CLIENT,
    redirect: pending.redirect,
    justRegistered: pending.justRegistered,
  };
}

// Saves the connection and issues the authorization code. Connecting the same agent again keeps its id,
// so apps still know the plans and changes it made before.
export async function approveConsent(args: {
  consentCode: string;
  userId: string;
}) {
  const pending = await mcpOAuth().pending(args);
  if (!pending || pending.expired) return NOT_VALID;
  const clientName = pending.clientName ?? UNNAMED_CLIENT;
  return main.transaction(async (tx) => {
    const updated = await tx.query(
      `update mcp.connections set client_name = $3
       where user_id = $1 and client_id = $2 and revoked_at is null returning id`,
      [args.userId, pending.clientId, clientName],
    );
    if (updated.length === 0) {
      await tx.query(
        `insert into mcp.connections (user_id, client_id, client_name) values ($1, $2, $3)`,
        [args.userId, pending.clientId, clientName],
      );
    }
    const redirectUri = await mcpOAuth().approve(args, tx);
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
    `select id, client_id, client_name, created_at, last_used_at from mcp.connections
     where user_id = $1 and revoked_at is null order by created_at desc`,
    [userId],
  );
  return rows.map((row) => ({
    id: row.id,
    clientName: row.client_name,
    createdAt: row.created_at,
    lastUsedAt: row.last_used_at,
  }));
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
