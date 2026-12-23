import { createHash } from "node:crypto";
import type { AppTool } from "~/features/mcp/server/routing";
import { pg } from "@soroi/auth";
import { pool } from "~/platform/db";

const main = pg(pool);

export type Computer = {
  userId: string;
  keyHash: string;
  name: string;
  tools: AppTool[];
};

type Row = {
  user_id: string;
  key_hash: string;
  name: string;
  tools: AppTool[];
};

function toComputer(row: Row | undefined): Computer | null {
  return row
    ? {
        userId: row.user_id,
        keyHash: row.key_hash,
        name: row.name,
        tools: row.tools,
      }
    : null;
}

export async function computerOf(userId: string) {
  const [row] = await main.query<Row>(
    `select user_id, key_hash, name, tools from mcp.computers where user_id = $1`,
    [userId],
  );
  return toComputer(row);
}

// The computer that sent the request, from `Authorization: Bearer <key>`.
export async function computerFromRequest(request: Request) {
  const match = /^Bearer\s+(\S+)$/i.exec(
    request.headers.get("authorization") ?? "",
  );
  if (!match?.[1]) return null;
  const [row] = await main.query<Row>(
    `select user_id, key_hash, name, tools from mcp.computers where key_hash = $1`,
    [createHash("sha256").update(match[1]).digest("hex")],
  );
  return toComputer(row);
}

export async function connectComputer(args: {
  userId: string;
  keyHash: string;
  name: string;
}) {
  await main.query(
    `insert into mcp.computers (user_id, key_hash, name) values ($1, $2, $3)
     on conflict (user_id) do update
     set key_hash = excluded.key_hash, name = excluded.name, tools = '[]', connected_at = now()`,
    [args.userId, args.keyHash, args.name],
  );
}

export async function saveTools(computer: Computer, tools: AppTool[]) {
  const next = JSON.stringify(tools);
  await main.query(
    `update mcp.computers set tools = $2::jsonb where key_hash = $1 and tools <> $2::jsonb`,
    [computer.keyHash, next],
  );
}

export async function disconnectComputer(userId: string) {
  await main.query(`delete from mcp.computers where user_id = $1`, [userId]);
}
