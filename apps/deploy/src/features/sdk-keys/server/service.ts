import type { KeyProduct } from "@soroi/suite/project-keys";
import { newKeyPair } from "@soroi/suite/project-keys";
import { identityQuery } from "~/features/accounts/server/service";

// SDK keys live in schema "keys" of Account's database. Account runs the migrations and grants
// Deploy its rights; Errors, Analytics and Issues check the keys that the SDK sends.

interface KeyRow {
  id: string;
  name: string;
  public_key: string;
  secret_hint: string;
  products: string[];
  created_at: Date;
  last_used_at: Date | null;
}

export async function listSdkKeys(workspaceId: string) {
  const { rows } = await identityQuery<KeyRow>(
    `select id, name, public_key, secret_hint, products, created_at, last_used_at
     from keys.project_keys where workspace_id = $1 and revoked_at is null
     order by created_at desc`,
    [workspaceId],
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    publicKey: row.public_key,
    secretHint: row.secret_hint,
    products: row.products,
    createdAt: row.created_at,
    lastUsedAt: row.last_used_at,
  }));
}

// The secret key leaves the server only in this answer. The database keeps its hash.
export async function createSdkKey(input: {
  workspaceId: string;
  userId: string;
  name: string;
  products: KeyProduct[];
}) {
  const pair = newKeyPair();
  const { rows } = await identityQuery<{ id: string }>(
    `insert into keys.project_keys
       (workspace_id, name, public_key, secret_hash, secret_hint, products, created_by)
     values ($1, $2, $3, $4, $5, $6, $7) returning id`,
    [
      input.workspaceId,
      input.name,
      pair.publicKey,
      pair.secretHash,
      pair.secretHint,
      [...new Set(input.products)],
      input.userId,
    ],
  );
  return {
    id: rows[0]?.id ?? "",
    name: input.name,
    publicKey: pair.publicKey,
    secretKey: pair.secretKey,
  };
}

// Apps cache a key for up to a minute, so a revoked key stops working within that time.
export async function revokeSdkKey(workspaceId: string, id: string) {
  const { rowCount } = await identityQuery(
    `update keys.project_keys set revoked_at = now()
     where id = $1 and workspace_id = $2 and revoked_at is null`,
    [id, workspaceId],
  );
  return (rowCount ?? 0) > 0;
}
